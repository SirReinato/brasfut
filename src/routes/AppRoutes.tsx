import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { MainGeral } from '../pages/Outlet';
import { Home } from '../pages/Home';

export function AppRoutes() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<MainGeral />}>
          <Route index element={<Home />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
