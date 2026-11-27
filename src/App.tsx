import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import LoginPage from './pages/LoginPage'
import PcToolVersionPage from './pages/PcToolVersionPage'
import PcToolVersionListPage from './pages/PcToolVersionListPage'
import {getFullPath}  from './config/constants';

const PrivateRoute = ({ children }: { children: React.ReactNode }) => {
  const token = sessionStorage.getItem('token')
  
  return token ? (
    <>{children}</>
  ) : (
    <Navigate to={getFullPath('login')} replace />
  )
}

function App() {
  const token = sessionStorage.getItem('token');
  return (
    <Router>
      <Routes>
        <Route path={getFullPath('login')} element={<LoginPage />} />
        <Route 
          path={getFullPath('pc-tools')} 
          element={
            <PrivateRoute>
                <PcToolVersionListPage moduleKey="pc-tools" />
              </PrivateRoute>
          } 
        />
        <Route 
          path={getFullPath('pc-tools/new')} 
          element={
            <PrivateRoute>
              <PcToolVersionPage moduleKey="pc-tools" />
            </PrivateRoute>
          } 
        />
        <Route
          path={getFullPath('pc-tools/edit/:id')}
          element={
            <PrivateRoute>
              <PcToolVersionPage moduleKey="pc-tools" />
            </PrivateRoute>
          }
        />
        <Route
          path={getFullPath('dvc-sys')}
          element={
            <PrivateRoute>
              <PcToolVersionListPage moduleKey="dvc-sys" />
            </PrivateRoute>
          }
        />
        <Route
          path={getFullPath('dvc-sys/new')}
          element={
            <PrivateRoute>
              <PcToolVersionPage moduleKey="dvc-sys" />
            </PrivateRoute>
          }
        />
        <Route
          path={getFullPath('dvc-sys/edit/:id')}
          element={
            <PrivateRoute>
              <PcToolVersionPage moduleKey="dvc-sys" />
            </PrivateRoute>
          }
        />
        <Route
          path={getFullPath('')}
          element={<Navigate to={token ? getFullPath('pc-tools') : getFullPath('login')} replace />}
        />
        <Route path="*" element={<Navigate to={token ? getFullPath('pc-tools') : getFullPath('login')} replace />} />
      </Routes>
    </Router>
  )
}

export default App
