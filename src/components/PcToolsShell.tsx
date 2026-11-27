import React from 'react';
import { Layout, Menu, Typography } from 'antd';
import type { MenuProps } from 'antd';
import { useLocation, useNavigate } from 'react-router-dom';
import { getFullPath } from '../config/constants';
import { VERSION_MODULES, type VersionModuleKey } from '../config/versionModules';

const { Sider, Content, Header } = Layout;
const { Title } = Typography;

type Props = {
  moduleKey: VersionModuleKey;
  active: 'list' | 'manage';
  headerTitle?: string;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
  contentPadding?: number | string;
};

const menuKeyOf = (pathname: string): VersionModuleKey => {
  if (pathname.includes('/dvc-sys')) return 'dvc-sys';
  return 'pc-tools';
};

export const PcToolsShell: React.FC<Props> = ({
  moduleKey,
  active,
  headerTitle,
  headerRight,
  children,
  contentPadding = 24,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const selectedKey = menuKeyOf(location.pathname) || moduleKey;

  const onClick: MenuProps['onClick'] = (e) => {
    const mod = VERSION_MODULES[e.key as VersionModuleKey];
    if (mod) navigate(getFullPath(mod.pathPrefix));
  };

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider width={236} theme="dark">
        <div style={{ padding: '24px 20px 20px' }}>
          <Title level={5} style={{ color: '#fff', margin: 0, lineHeight: 1.4, fontWeight: 600 }}>
            资源版本管理系统
          </Title>
        </div>
        <Menu
          theme="dark"
          mode="inline"
          onClick={onClick}
          selectedKeys={[selectedKey]}
          style={{
            borderInlineEnd: 'none',
            padding: '4px 8px 16px',
            background: 'transparent',
          }}
          items={[
            {
              type: 'group',
              label: ' ',
              children: [
                {
                  key: 'pc-tools',
                  label: VERSION_MODULES['pc-tools'].menuLabel,
                },
                {
                  key: 'dvc-sys',
                  label: VERSION_MODULES['dvc-sys'].menuLabel,
                },
              ],
            },
          ]}
        />
      </Sider>
      <Layout>
        <Header
          style={{
            background: 'linear-gradient(90deg, #001529 0%, #06224d 60%, #0a2f63 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0 20px',
          }}
        >
          <div style={{ color: 'rgba(255,255,255,0.85)' }}>
            {headerTitle ?? (active === 'list' ? '版本列表' : '发布新版本')}
          </div>
          <div>{headerRight}</div>
        </Header>
        <Content style={{ padding: contentPadding, background: '#f5f7fb' }}>{children}</Content>
      </Layout>
    </Layout>
  );
};
