import { API } from './api';
import { buildDvcSysCosKey, buildPcToolCosKey } from '../utils/cos';

export type VersionModuleKey = 'pc-tools' | 'dvc-sys';

export type VersionModule = {
  key: VersionModuleKey;
  pathPrefix: string;
  menuLabel: string;
  fileLabel: string;
  uploadHint: string;
  whitesExtra: string;
  listApi: string;
  reportApi: string;
  editApi: string;
  onlineApi: string;
  offlineApi: string;
  buildCosKey: (plainFileName: string, version: string) => string;
  deviceModels?: string[];
};

export const VERSION_MODULES: Record<VersionModuleKey, VersionModule> = {
  'pc-tools': {
    key: 'pc-tools',
    pathPrefix: 'pc-tools',
    menuLabel: 'PC工具版本管理',
    fileLabel: 'PC工具文件',
    uploadHint: '每次发布上传一个PC工具文件',
    whitesExtra: '填写 PC 工具序列号，多个以英文逗号分隔',
    listApi: API.GET_PC_TOOL_FILE_LIST,
    reportApi: API.REPORT_PC_TOOL_FILE_INFO,
    editApi: API.EDIT_UPGRADE_PC_TOOL_INFO,
    onlineApi: API.ONLINE_UPGRADE_PC_TOOL,
    offlineApi: API.OFFLINE_UPGRADE_PC_TOOL,
    buildCosKey: buildPcToolCosKey,
  },
  'dvc-sys': {
    key: 'dvc-sys',
    pathPrefix: 'dvc-sys',
    menuLabel: '设备系统版本管理',
    fileLabel: '设备系统文件',
    uploadHint: '每次发布上传一个设备系统文件',
    whitesExtra: '填写设备序列号，多个以英文逗号分隔',
    listApi: API.GET_DVC_SYS_FILE_LIST,
    reportApi: API.REPORT_DVC_SYS_FILE_INFO,
    editApi: API.EDIT_UPGRADE_DVC_SYS_INFO,
    onlineApi: API.ONLINE_UPGRADE_DVC_SYS,
    offlineApi: API.OFFLINE_UPGRADE_DVC_SYS,
    buildCosKey: buildDvcSysCosKey,
    deviceModels: ['D4'],
  },
};
