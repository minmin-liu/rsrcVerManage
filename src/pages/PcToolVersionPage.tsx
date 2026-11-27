import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Card, Form, Input, Select, Spin, message, Progress, Switch, Upload } from 'antd';
import { InboxOutlined, LogoutOutlined } from '@ant-design/icons';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import { getFullPath } from '../config/constants';
import { VERSION_MODULES, type VersionModuleKey } from '../config/versionModules';
import { createCosClient, getCosTmpSecretFgn } from '../utils/cos';
import { computeFileMd5 } from '../utils/hash';
import '../styles/PcToolVersionPage.css';
import { PcToolsShell } from '../components/PcToolsShell';

type FormValues = {
  version: string;
  updateNotes: string;
  forceUpdate: boolean;
  whites: string;
  model?: string;
  file: any[];
};

const containsChinese = (text: string) => /[\u3400-\u9FFF]/.test(text);

// 目标：文件名在浏览器/URL 展示时不出现需要转义的字符（如空格->%20）
// 仅允许 RFC3986 unreserved: ALPHA / DIGIT / "-" / "." / "_" / "~"
const isUrlSafeFileName = (name: string) => /^[A-Za-z0-9._~-]+$/.test(name);

const validatePcToolFileName = (plainName: string) => {
  if (containsChinese(plainName)) {
    return '文件名不能包含中文，请重命名后再上传';
  }
  if (!isUrlSafeFileName(plainName)) {
    return '文件名不能包含空格或特殊字符，仅允许字母、数字、点(.)、下划线(_)、中划线(-)、波浪线(~)';
  }
  return null;
};

const getPlainFileName = (name: string) => {
  const safe = name.replaceAll('\\', '/');
  const parts = safe.split('/');
  return parts[parts.length - 1] || name;
};

type EditRecord = {
  id?: string | number | null;
  name?: string;
  url?: string;
  size?: number;
  md5?: string;
  ver?: string;
  note?: string;
  forced?: number;
  whites?: string;
  status?: number;
};

const mapFileToEditRecord = (f: any): EditRecord => ({
  id: f?.id ?? null,
  name: f?.name ?? '-',
  url: f?.url ?? '',
  size: Number(f?.size ?? 0),
  md5: f?.md5 ?? '',
  ver: f?.ver ?? '',
  note: f?.note ?? '',
  forced: Number(f?.forced ?? 0),
  whites: f?.whites ?? '',
  status: Number(f?.status ?? -1),
});

type Props = {
  moduleKey?: VersionModuleKey;
};

const PcToolVersionPage: React.FC<Props> = ({ moduleKey = 'pc-tools' }) => {
  const navigate = useNavigate();
  const mod = VERSION_MODULES[moduleKey];
  const location = useLocation();
  const { id: idParam } = useParams<{ id: string }>();
  const isEdit = Boolean(idParam);
  const editId = Number(idParam);
  const stateRecord = (location.state as { record?: EditRecord } | null)?.record;
  const [editRecord, setEditRecord] = useState<EditRecord | undefined>(
    stateRecord && Number(stateRecord.id) === editId ? stateRecord : undefined
  );
  const [loadingRecord, setLoadingRecord] = useState(isEdit && !editRecord);
  const editStatus = Number(editRecord?.status ?? -1);
  const canEditVersion = !isEdit || editStatus === 0;
  const canEditMeta = !isEdit || editStatus !== 3;
  const [submitting, setSubmitting] = useState(false);
  const [uploadPercent, setUploadPercent] = useState<number>(0);
  const cosRef = useRef<any>(null);
  const taskIdRef = useRef<string | null>(null);
  const [form] = Form.useForm<FormValues>();

  useEffect(() => {
    if (!isEdit) return;
    if (!Number.isFinite(editId)) {
      message.error('无效的条目ID');
      navigate(getFullPath(mod.pathPrefix));
      return;
    }
    const applyRecord = (record: EditRecord) => {
      setEditRecord(record);
      form.setFieldsValue({
        version: record.ver ?? '',
        updateNotes: record.note ?? '',
        forceUpdate: !!record.forced,
        whites: record.whites ?? '',
        model: defaultModel,
        file: [],
      });
    };
    if (stateRecord && Number(stateRecord.id) === editId) {
      applyRecord(stateRecord);
      setLoadingRecord(false);
      return;
    }
    let cancelled = false;
    setLoadingRecord(true);
    (async () => {
      try {
        const resp = await axios.post(mod.listApi, {}, {});
        const { errCode, errMsg, data } = resp.data || {};
        if (cancelled) return;
        if (errCode !== 0) {
          message.error(errMsg || '获取条目失败');
          navigate(getFullPath(mod.pathPrefix));
          return;
        }
        const files = data?.files || [];
        const found = files.find((f: any) => Number(f?.id) === editId);
        if (!found) {
          message.error('未找到对应条目');
          navigate(getFullPath(mod.pathPrefix));
          return;
        }
        applyRecord(mapFileToEditRecord(found));
      } catch (e) {
        if (cancelled) return;
        console.error('获取编辑条目失败:', e);
        message.error('获取条目失败，请稍后重试');
        navigate(getFullPath(mod.pathPrefix));
      } finally {
        if (!cancelled) setLoadingRecord(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isEdit, editId, form, navigate, stateRecord, mod.listApi, mod.pathPrefix]);

  const deviceModels = mod.deviceModels || [];
  const hasDeviceModel = deviceModels.length > 0;
  const defaultModel = deviceModels[0] || 'D4';

  const initialValues = useMemo<FormValues>(
    () => ({
      version: editRecord?.ver ?? '',
      updateNotes: editRecord?.note ?? '',
      forceUpdate: !!editRecord?.forced,
      whites: editRecord?.whites ?? '',
      model: defaultModel,
      file: [],
    }),
    [editRecord, defaultModel]
  );

  const handleLogout = () => {
    sessionStorage.removeItem('token');
    navigate(getFullPath('login'));
    message.success('已退出登录');
  };

  const handleBackToList = () => {
    // 返回列表：若正在上传，尽力取消任务
    try {
      const cos = cosRef.current;
      const taskId = taskIdRef.current;
      if (submitting && cos && taskId) {
        cos.cancelTask(taskId);
      }
    } catch {
      // ignore
    } finally {
      taskIdRef.current = null;
      cosRef.current = null;
      setSubmitting(false);
      setUploadPercent(0);
      navigate(getFullPath(mod.pathPrefix));
    }
  };

  const beforeUpload = (file: File) => {
    const plainName = getPlainFileName(file.name);
    const err = validatePcToolFileName(plainName);
    if (err) {
      message.error(err);
      return Upload.LIST_IGNORE;
    }
    return false; // 阻止 antd 自动上传，交由表单提交时统一处理
  };

  const normFile = (e: any) => {
    if (Array.isArray(e)) return e;
    return e?.fileList ?? [];
  };

  const onFinish = async (values: FormValues) => {
    if (isEdit && !canEditMeta && !canEditVersion) {
      message.warning('当前状态不可编辑');
      return;
    }

    const version = (canEditVersion ? values.version : editRecord?.ver || values.version || '').trim();
    const updateNotes = (canEditMeta ? values.updateNotes : editRecord?.note || values.updateNotes || '').trim();
    const forceUpdate = canEditMeta ? !!values.forceUpdate : !!editRecord?.forced;
    const whites = (canEditMeta ? values.whites : editRecord?.whites || values.whites || '').trim();
    const model = hasDeviceModel ? (values.model || defaultModel) : undefined;

    if (isEdit) {
      const id = editId;
      if (!Number.isFinite(id)) {
        message.error('缺少条目ID，无法保存');
        return;
      }
      setSubmitting(true);
      try {
        const resp = await axios.post(
          mod.editApi,
          {
            id,
            ver: version,
            note: updateNotes,
            forced: forceUpdate ? 1 : 0,
            whites,
          },
          {}
        );
        const { errCode, errMsg } = resp.data || {};
        if (errCode === 0) {
          message.success('保存成功');
          form.resetFields();
          navigate(getFullPath(mod.pathPrefix));
        } else {
          message.error(errMsg || '保存失败');
        }
      } catch (e) {
        console.error('编辑失败:', e);
        message.error('保存失败，请稍后重试');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const fileItem = values.file?.[0];
    const fileObj: File | undefined = fileItem?.originFileObj;
    if (!fileObj) {
      message.error(`请选择要上传的${mod.fileLabel}`);
      return;
    }

    const plainName = getPlainFileName(fileObj.name);
    const nameErr = validatePcToolFileName(plainName);
    if (nameErr) {
      message.error(nameErr);
      return;
    }

    setSubmitting(true);
    setUploadPercent(0);
    try {
      // 1) 获取临时密钥（拿到 bucket/region，同时注入 COS 客户端缓存，避免 SDK 立即二次拉取）
      const sts = await getCosTmpSecretFgn();
      const bucket = sts.bucket;
      const region = sts.region;

      // 2) 直传 COS（大文件通过 SliceSize 自动分块上传）
      const cos = createCosClient(sts);
      cosRef.current = cos;
      const key = mod.buildCosKey(plainName, '');

      await cos.uploadFile({
        Bucket: bucket,
        Region: region,
        Key: key,
        Body: fileObj,
        SliceSize: 1024 * 1024 * 5,
        ChunkSize: 1024 * 1024, // 每块 1MB（可按需调整）
        onTaskReady: (taskId: string) => {
          taskIdRef.current = taskId;
        },
        onProgress: (p: any) => {
          const percent = Math.floor(((p?.percent ?? 0) as number) * 100);
          setUploadPercent(percent);
        },
      });

      setUploadPercent(100);

      // 3) 计算MD5（用于后端校验）
      const md5 = await computeFileMd5(fileObj);

      // 4) 上传成功后，上报后端（取代旧 publish 接口）
      const resp = await axios.post(
        mod.reportApi,
        {
          objectKey: key,
          size: fileObj.size,
          md5,
          ver: version,
          note: updateNotes,
          forced: forceUpdate ? 1 : 0,
          whites,
          ...(model ? { model } : {}),
        },
        {}
      );

      const { errCode, errMsg } = resp.data || {};
      if (errCode === 0) {
        message.success('提交成功');
        form.resetFields();
        setUploadPercent(0);
        navigate(getFullPath(mod.pathPrefix));
      } else {
        message.error(errMsg || '上报失败（已上传至COS）');
      }
    } catch (e) {
      console.error('发布失败:', e);
      message.error('发布失败，请稍后重试');
    } finally {
      taskIdRef.current = null;
      cosRef.current = null;
      setSubmitting(false);
    }
  };

  return (
    <PcToolsShell
      moduleKey={moduleKey}
      active="manage"
      headerTitle={isEdit ? '编辑版本' : '发布新版本'}
      headerRight={
        <>
          <Button type="text" onClick={handleBackToList} style={{ color: '#fff' }}>
            返回列表
          </Button>
          <Button type="text" icon={<LogoutOutlined />} onClick={handleLogout} style={{ color: '#fff' }}>
            退出登录
          </Button>
        </>
      }
    >
      <div className="pcvm-content-inner">
        <Card className="pcvm-card" title={isEdit ? '编辑版本' : '发布新版本'}>
          {isEdit && loadingRecord ? (
            <div style={{ textAlign: 'center', padding: '48px 0' }}>
              <Spin />
            </div>
          ) : null}
          {submitting && !isEdit ? (
            <div className="pcvm-progress">
              <div style={{ marginBottom: 8, color: 'rgba(0,0,0,0.65)' }}>上传进度</div>
              <Progress percent={uploadPercent} />
            </div>
          ) : null}
          {!(isEdit && loadingRecord) ? (
          <Form<FormValues>
            form={form}
            layout="vertical"
            initialValues={initialValues}
            onFinish={onFinish}
            requiredMark
          >
              {isEdit ? (
                <Form.Item label={mod.fileLabel}>
                  <Input value={editRecord?.name || '-'} disabled />
                </Form.Item>
              ) : (
                <Form.Item
                  label={mod.fileLabel}
                  name="file"
                  valuePropName="fileList"
                  getValueFromEvent={normFile}
                  rules={[
                    {
                      validator: async (_, fileList) => {
                        if (!fileList || fileList.length === 0) throw new Error('请选择文件');
                        if (fileList.length > 1) throw new Error('一次只能上传一个文件');
                        const f: File | undefined = fileList?.[0]?.originFileObj;
                        if (!f) throw new Error('文件不可用，请重新选择');
                        const plainName = getPlainFileName(f.name);
                        const err = validatePcToolFileName(plainName);
                        if (err) throw new Error(err);
                      },
                    },
                  ]}
                >
                  <Upload.Dragger
                    maxCount={1}
                    multiple={false}
                    beforeUpload={beforeUpload}
                    accept="*"
                  >
                    <p className="ant-upload-drag-icon">
                      <InboxOutlined />
                    </p>
                    <p className="ant-upload-text">点击或拖拽文件到此处</p>
                    <p className="ant-upload-hint">{mod.uploadHint}</p>
                  </Upload.Dragger>
                </Form.Item>
              )}

              {hasDeviceModel ? (
                <Form.Item
                  label="设备型号"
                  name="model"
                  rules={[{ required: true, message: '请选择设备型号' }]}
                >
                  <Select
                    disabled={isEdit}
                    options={deviceModels.map((m) => ({ value: m, label: m }))}
                    placeholder="请选择设备型号"
                  />
                </Form.Item>
              ) : null}

              <Form.Item
                label="版本号"
                name="version"
                rules={[
                  { required: true, message: '请输入版本号' },
                  { max: 64, message: '版本号过长' },
                ]}
              >
                <Input placeholder="例如：1.0.0" disabled={!canEditVersion} />
              </Form.Item>

              <Form.Item
                label="更新说明"
                name="updateNotes"
                rules={[
                  { required: true, message: '请输入更新说明' },
                  { max: 2000, message: '更新说明过长' },
                ]}
              >
                <Input.TextArea
                  placeholder="请输入本次更新内容"
                  autoSize={{ minRows: 4, maxRows: 10 }}
                  disabled={!canEditMeta}
                />
              </Form.Item>

              <Form.Item
                label="白名单"
                name="whites"
                extra={mod.whitesExtra}
                rules={[{ max: 4000, message: '白名单过长' }]}
              >
                <Input.TextArea
                  placeholder="例如：SN001,SN002,SN003"
                  autoSize={{ minRows: 3, maxRows: 8 }}
                  disabled={!canEditMeta}
                />
              </Form.Item>

              <Form.Item label="是否强制更新" name="forceUpdate" valuePropName="checked">
                <Switch checkedChildren="强制" unCheckedChildren="非强制" disabled={!canEditMeta} />
              </Form.Item>

              <div className="pcvm-actions">
                <Button onClick={handleBackToList} disabled={false}>
                  返回列表
                </Button>
                <Button
                  type="primary"
                  htmlType="submit"
                  loading={submitting}
                  disabled={isEdit && !canEditMeta && !canEditVersion}
                >
                  确认
                </Button>
              </div>
          </Form>
          ) : null}
        </Card>
      </div>
    </PcToolsShell>
  );
};

export default PcToolVersionPage;

