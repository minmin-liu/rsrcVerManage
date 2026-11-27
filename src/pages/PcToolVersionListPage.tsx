import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, Card, Modal, Space, Table, Tooltip, message } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { LogoutOutlined, PlusOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { getFullPath } from '../config/constants';
import { VERSION_MODULES, type VersionModuleKey } from '../config/versionModules';
import '../styles/PcToolVersionListPage.css';
import { PcToolsShell } from '../components/PcToolsShell';

type Row = {
  key: string;
  id?: string | number | null;
  name: string;
  url: string;
  note: string;
  forced: number;
  size: number;
  md5: string;
  ver: string;
  ctime: string;
  time: string;
  status: number;
  whites?: string;
};

const STATUS_LABEL: Record<number, string> = {
  0: '未发布',
  1: '白名单发布',
  2: '全量发布',
  3: '已取消发布',
};

const formatWhitesHint = (whites?: string) => {
  const text = (whites || '').trim();
  return text ? `当前白名单：${text}` : '当前白名单：（空）';
};

const DEFAULT_COL_WIDTHS: Record<string, number> = {
  name: 180,
  model: 96,
  size: 96,
  ver: 120,
  forced: 72,
  note: 140,
  status: 120,
  ctime: 168,
  time: 168,
  actions: 240,
};

type ResizeHeaderProps = React.ThHTMLAttributes<HTMLTableCellElement> & {
  width?: number;
  onResize?: (width: number) => void;
};

const ResizableTitle: React.FC<ResizeHeaderProps> = (props) => {
  const { onResize, width, children, style, ...rest } = props;
  if (!width || !onResize) {
    return (
      <th {...rest} style={style}>
        {children}
      </th>
    );
  }
  return (
    <th {...rest} style={{ ...style, width, position: 'relative' }}>
      {children}
      <span
        className="pcvml-col-resizer"
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          const startX = e.clientX;
          const startW = width;
          const onMove = (ev: MouseEvent) => {
            onResize(Math.max(64, startW + ev.clientX - startX));
          };
          const onUp = () => {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            document.body.style.cursor = '';
            document.body.style.userSelect = '';
          };
          document.body.style.cursor = 'col-resize';
          document.body.style.userSelect = 'none';
          document.addEventListener('mousemove', onMove);
          document.addEventListener('mouseup', onUp);
        }}
      />
    </th>
  );
};

type Props = {
  moduleKey?: VersionModuleKey;
};

const PcToolVersionListPage: React.FC<Props> = ({ moduleKey = 'pc-tools' }) => {
  const navigate = useNavigate();
  const mod = VERSION_MODULES[moduleKey];
  const [loading, setLoading] = useState(false);
  const [dataSource, setDataSource] = useState<Row[]>([]);
  const [pagination, setPagination] = useState<{ current: number; pageSize: number }>({
    current: 1,
    pageSize: 10,
  });

  const [actingKey, setActingKey] = useState<string | null>(null);
  const [colWidths, setColWidths] = useState<Record<string, number>>(DEFAULT_COL_WIDTHS);

  const setColWidth = useCallback((key: string, width: number) => {
    setColWidths((prev) => ({ ...prev, [key]: width }));
  }, []);

  const handleLogout = () => {
    sessionStorage.removeItem('token');
    navigate(getFullPath('login'));
    message.success('已退出登录');
  };

  const fetchList = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await axios.post(mod.listApi, {}, {});
      const { errCode, errMsg, data } = resp.data || {};
      if (errCode !== 0) {
        message.error(errMsg || '获取列表失败');
        setDataSource([]);
        return;
      }
      const files = data?.files || [];
      const rows: Row[] = files.map((f: any, idx: number) => ({
        key: String(f?.id ?? `${f?.name ?? 'row'}-${idx}`),
        id: f?.id ?? null,
        name: f?.name ?? '-',
        url: f?.url ?? '',
        size: Number(f?.size ?? 0),
        md5: f?.md5 ?? '',
        ver: f?.ver ?? '',
        note: f?.note ?? '',
        forced: Number(f?.forced ?? 0),
        ctime: f?.ctime ?? '',
        time: f?.time ?? '',
        status: Number(f?.status ?? -1),
        whites: f?.whites ?? '',
      }));
      setDataSource(rows);
    } catch (e) {
      console.error('获取版本列表失败:', e);
      message.error('获取列表失败，请稍后重试');
      setDataSource([]);
    } finally {
      setLoading(false);
    }
  }, [mod.listApi]);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  const handleEdit = (record: Row) => {
    const id = getRecordId(record);
    if (id === null) return;
    navigate(getFullPath(`${mod.pathPrefix}/edit/${id}`), { state: { record } });
  };

  const getRecordId = (record: Row) => {
    const id = Number(record.id);
    if (!Number.isFinite(id) || record.id === null || record.id === undefined || record.id === '') {
      message.error('缺少条目ID，无法操作');
      return null;
    }
    return id;
  };

  const handleOnline = async (record: Row, type: 1 | 2) => {
    const id = getRecordId(record);
    if (id === null) return;
    setActingKey(record.key);
    try {
      const resp = await axios.post(mod.onlineApi, { id, type }, {});
      const { errCode, errMsg } = resp.data || {};
      if (errCode === 0) {
        message.success(type === 1 ? '白名单发布成功' : '全量发布成功');
        await fetchList();
      } else {
        message.error(errMsg || '发布失败');
      }
    } catch (e) {
      console.error('发布失败:', e);
      message.error('发布失败，请稍后重试');
    } finally {
      setActingKey(null);
    }
  };

  const handleOffline = async (record: Row, type: 1 | 2) => {
    const id = getRecordId(record);
    if (id === null) return;
    setActingKey(record.key);
    try {
      const resp = await axios.post(mod.offlineApi, { id, type }, {});
      const { errCode, errMsg } = resp.data || {};
      if (errCode === 0) {
        message.success(type === 1 ? '已取消白名单发布' : '已取消发布');
        await fetchList();
      } else {
        message.error(errMsg || '取消发布失败');
      }
    } catch (e) {
      console.error('取消发布失败:', e);
      message.error('取消发布失败，请稍后重试');
    } finally {
      setActingKey(null);
    }
  };

  const confirmOnlineFull = (record: Row) => {
    Modal.confirm({
      title: '确认全量发布？',
      okText: '确认',
      cancelText: '返回',
      onOk: () => handleOnline(record, 2),
    });
  };

  const confirmOffline = (record: Row, type: 1 | 2) => {
    const isWhitelist = type === 1;
    Modal.confirm({
      title: isWhitelist ? '确认取消白名单发布？' : '确认取消发布？',
      content: isWhitelist ? '将回到未发布。' : '取消后不可再修改，需重新创建。',
      okText: '确认',
      cancelText: '返回',
      okButtonProps: { danger: true },
      onOk: () => handleOffline(record, type),
    });
  };

  const renderActions = (record: Row) => {
    const acting = actingKey === record.key;
    const editBtn = (
      <Button type="link" size="small" onClick={() => handleEdit(record)} disabled={acting}>
        编辑
      </Button>
    );
    if (record.status === 0) {
      return (
        <Space size={0} wrap>
          {editBtn}
          <Tooltip title={formatWhitesHint(record.whites)}>
            <Button type="link" size="small" loading={acting} onClick={() => handleOnline(record, 1)}>
              白名单发布
            </Button>
          </Tooltip>
        </Space>
      );
    }
    if (record.status === 1) {
      return (
        <Space size={0} wrap>
          {editBtn}
          <Tooltip title={formatWhitesHint(record.whites)}>
            <Button type="link" size="small" loading={acting} onClick={() => confirmOffline(record, 1)}>
              取消白名单发布
            </Button>
          </Tooltip>
          <Button type="link" size="small" disabled={acting} onClick={() => confirmOnlineFull(record)}>
            全量发布
          </Button>
        </Space>
      );
    }
    if (record.status === 2) {
      return (
        <Space size={0} wrap>
          {editBtn}
          <Button type="link" size="small" loading={acting} onClick={() => confirmOffline(record, 2)}>
            取消发布
          </Button>
        </Space>
      );
    }
    return '--';
  };

  const columns: ColumnsType<Row> = useMemo(() => {
    const withResize = (key: string, col: ColumnsType<Row>[number]) => ({
      ...col,
      width: colWidths[key],
      onHeaderCell: () => ({
        width: colWidths[key],
        onResize: (w: number) => setColWidth(key, w),
      }),
    });
    return [
      withResize('name', { title: '文件名', dataIndex: 'name', key: 'name', ellipsis: true }),
      ...(mod.deviceModels?.length
        ? [
            withResize('model', {
              title: '设备型号',
              key: 'model',
              render: () => mod.deviceModels![0],
            }),
          ]
        : []),
      withResize('size', {
        title: '大小(MB)',
        dataIndex: 'size',
        key: 'size',
        render: (v: number) => {
          const mb = Number(v || 0) / (1024 * 1024);
          if (!mb) return '0';
          return mb >= 10 ? mb.toFixed(1) : mb.toFixed(2);
        },
      }),
      withResize('ver', { title: '版本号', dataIndex: 'ver', key: 'ver', ellipsis: true }),
      withResize('forced', {
        title: '强制',
        dataIndex: 'forced',
        key: 'forced',
        render: (v: number) => (v ? '是' : '否'),
      }),
      withResize('note', { title: '更新说明', dataIndex: 'note', key: 'note', ellipsis: true }),
      withResize('status', {
        title: '发布状态',
        dataIndex: 'status',
        key: 'status',
        render: (v: number, record) => (
          <Tooltip title={formatWhitesHint(record.whites)}>
            <span>{STATUS_LABEL[v] ?? '-'}</span>
          </Tooltip>
        ),
      }),
      withResize('ctime', {
        title: '创建时间',
        dataIndex: 'ctime',
        key: 'ctime',
        ellipsis: true,
        render: (v: string) => v || '-',
      }),
      withResize('time', {
        title: '发布时间',
        dataIndex: 'time',
        key: 'time',
        ellipsis: true,
        render: (v: string, record) => (record.status === 0 || !v ? '-' : v),
      }),
      withResize('actions', {
        title: '操作',
        key: 'actions',
        render: (_: unknown, record: Row) => renderActions(record),
      }),
    ];
  }, [colWidths, setColWidth, actingKey, mod.deviceModels]);

  return (
    <PcToolsShell
      moduleKey={moduleKey}
      active="list"
      contentPadding="16px 12px"
      headerRight={
        <Button type="text" icon={<LogoutOutlined />} onClick={handleLogout} style={{ color: '#fff' }}>
          退出登录
        </Button>
      }
    >
      <div className="pcvml-content-inner">
        <Card
          className="pcvml-card"
          title="版本列表"
          extra={
            <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate(getFullPath(`${mod.pathPrefix}/new`))}>
              新建
            </Button>
          }
        >
          <Table<Row>
            className="pcvml-table"
            columns={columns}
            dataSource={dataSource}
            rowKey="key"
            components={{
              header: { cell: ResizableTitle },
            }}
            pagination={{
              current: pagination.current,
              pageSize: pagination.pageSize,
              showSizeChanger: true,
              pageSizeOptions: [10, 20, 50, 100],
              showTotal: (total) => `共 ${total} 条`,
              onChange: (current, pageSize) => setPagination({ current, pageSize }),
              onShowSizeChange: (_current, pageSize) => setPagination({ current: 1, pageSize }),
            }}
            loading={loading}
            locale={{ emptyText: '暂无数据' }}
            tableLayout="fixed"
            scroll={{ x: Object.values(colWidths).reduce((sum, w) => sum + w, 0), y: 52 * 10 }}
          />
        </Card>
      </div>
    </PcToolsShell>
  );
};

export default PcToolVersionListPage;

