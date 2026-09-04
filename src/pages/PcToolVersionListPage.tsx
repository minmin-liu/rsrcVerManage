import React, { useCallback, useEffect, useState } from 'react';
import { Button, Card, Space, Table, message } from 'antd';
import { LogoutOutlined, PlusOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { API } from '../config/api';
import { getFullPath } from '../config/constants';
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

const PcToolVersionListPage: React.FC = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [dataSource, setDataSource] = useState<Row[]>([]);
  const [pagination, setPagination] = useState<{ current: number; pageSize: number }>({
    current: 1,
    pageSize: 10,
  });

  const [actingKey, setActingKey] = useState<string | null>(null);

  const handleLogout = () => {
    sessionStorage.removeItem('token');
    navigate(getFullPath('login'));
    message.success('已退出登录');
  };

  const fetchList = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await axios.post(API.GET_PC_TOOL_FILE_LIST, {}, {});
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
      console.error('获取PC工具列表失败:', e);
      message.error('获取列表失败，请稍后重试');
      setDataSource([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  const handleEdit = (record: Row) => {
    navigate(getFullPath('pc-tools/new'), { state: { mode: 'edit', record } });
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
      const resp = await axios.post(API.ONLINE_UPGRADE_PC_TOOL, { id, type }, {});
      const { errCode, errMsg } = resp.data || {};
      if (errCode === 0) {
        message.success(type === 1 ? '白名单发布成功' : '全量发布成功');
        await fetchList();
      } else {
        message.error(errMsg || '发布失败');
      }
    } catch (e) {
      console.error('发布PC工具失败:', e);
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
      const resp = await axios.post(API.OFFLINE_UPGRADE_PC_TOOL, { id, type }, {});
      const { errCode, errMsg } = resp.data || {};
      if (errCode === 0) {
        message.success(type === 1 ? '已取消白名单发布' : '已取消发布');
        await fetchList();
      } else {
        message.error(errMsg || '取消发布失败');
      }
    } catch (e) {
      console.error('取消发布PC工具失败:', e);
      message.error('取消发布失败，请稍后重试');
    } finally {
      setActingKey(null);
    }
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
          <Button type="link" size="small" loading={acting} onClick={() => handleOnline(record, 1)}>
            白名单发布
          </Button>
        </Space>
      );
    }
    if (record.status === 1) {
      return (
        <Space size={0} wrap>
          {editBtn}
          <Button type="link" size="small" loading={acting} onClick={() => handleOffline(record, 1)}>
            取消白名单发布
          </Button>
          <Button type="link" size="small" disabled={acting} onClick={() => handleOnline(record, 2)}>
            全量发布
          </Button>
        </Space>
      );
    }
    if (record.status === 2) {
      return (
        <Space size={0} wrap>
          {editBtn}
          <Button type="link" size="small" loading={acting} onClick={() => handleOffline(record, 2)}>
            取消发布
          </Button>
        </Space>
      );
    }
    return '--';
  };

  const columns = [
    { title: '文件名', dataIndex: 'name', key: 'name', width: '16%', ellipsis: true },
    { title: '大小(B)', dataIndex: 'size', key: 'size', width: '8%' },
    { title: '版本号', dataIndex: 'ver', key: 'ver', width: '10%', ellipsis: true },
    { title: '强制', dataIndex: 'forced', key: 'forced', width: '6%', render: (v: number) => (v ? '是' : '否') },
    { title: '更新说明', dataIndex: 'note', key: 'note', width: '10%', ellipsis: true },
    {
      title: '发布状态',
      dataIndex: 'status',
      key: 'status',
      width: '9%',
      render: (v: number) => STATUS_LABEL[v] ?? '-',
    },
    { title: '创建时间', dataIndex: 'ctime', key: 'ctime', width: '12%', ellipsis: true, render: (v: string) => v || '-' },
    { title: '发布时间', dataIndex: 'time', key: 'time', width: '12%', ellipsis: true, render: (v: string) => v || '-' },
    {
      title: '操作',
      key: 'actions',
      width: '17%',
      render: (_: unknown, record: Row) => renderActions(record),
    },
  ];

  return (
    <PcToolsShell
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
            <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate(getFullPath('pc-tools/new'))}>
              新建
            </Button>
          }
        >
          <Table<Row>
            className="pcvml-table"
            columns={columns as any}
            dataSource={dataSource}
            rowKey="key"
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
            // 仅纵向滚动，避免出现左右滑动条
            scroll={{ y: 52 * 10 }}
          />
        </Card>
      </div>
    </PcToolsShell>
  );
};

export default PcToolVersionListPage;

