import React, { useEffect } from "react";
import ReactDOM from "react-dom/client";
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";
import { Toaster } from "react-hot-toast";
import { MotionConfig } from "motion/react";

import { ThemeProvider } from "./context/ThemeContext.tsx";
import { safeStorage } from "./utils/safeStorage.ts";
import App from "./pages/public/App.tsx";
import Home from "./pages/home/Home.tsx";
import AdminUsers from "./pages/admin/AdminUsers.tsx";
import Perfil from "./pages/profile/Perfil.tsx";
import { AuthProvider } from "./context/AuthContext.tsx";
import Documentos from "./pages/documents/Documentos.tsx";
import MidiasSociais from "./pages/social/SocialMedia.tsx";
import Videos from "./pages/videos/Videos.tsx";
import ActivityLogs from "./pages/admin/ActivityLogs.tsx";
import Faq from "./pages/faq/Faq.tsx";
import ResetPassword from "./pages/public/ResetPassword.tsx";
import AdminCourses from "./pages/admin/AdminCourses.tsx";
import AdminCourseEditor from "./pages/admin/AdminCourseEditor.tsx";
import CoursesPage from "./pages/courses/CoursesPage.tsx";
import LessonPlayer from "./pages/courses/LessonPlayer.tsx";
import QuizPlayer from "./pages/courses/QuizPlayer.tsx";
import NotFoundPage from "./pages/public/NotFoundPage.tsx";
import AdminCalendar from "./pages/admin/AdminCalendar.tsx";
import EnneagramPage from "./pages/profile/EnneagramPage.tsx";
import EnneagramResultsPage from "./pages/profile/EnneagramResultsPage.tsx";
import Empresa from "./pages/company/Empresa.tsx";
import Feedbacks from "./pages/feedbacks/Feedbacks.tsx";
import AdminGestao from "./pages/admin/AdminGestao.tsx";
import AdminStatistics from "./pages/admin/AdminStatistics.tsx";
import InternalGestao from "./pages/internal/InternalGestao.tsx";
import ContentGestao from "./pages/content/ContentGestao.tsx";
import MuralDeAvisos from "./pages/notices/MuralDeAvisos.tsx";
import HelpDeskKanban from "./pages/itsm/HelpDeskKanban.tsx";
import ITInventory from "./pages/admin/ITInventory.tsx";
import WidgetTenants from "./pages/itsm/WidgetTenants.tsx";
import MeetingRecords from "./pages/meetings/MeetingRecords.tsx";
import Arquivos from "./pages/archives/Arquivos.tsx";
import SupportWidget from "./components/layout/SupportWidget.tsx";
import Acompanhar from "./pages/public/Acompanhar.tsx";
import MeusChamados from "./pages/internal/MeusChamados.tsx";
import MinhasTarefas from "./pages/internal/MinhasTarefas.tsx";
import DiretoriaGestao from "./pages/diretoria/DiretoriaGestao.tsx";
import TarefasCeo from "./pages/diretoria/TarefasCeo.tsx";
import PraiseWall from "./pages/internal/PraiseWall.tsx";
import GroupsManagement from "./pages/admin/GroupsManagement.tsx";
import ProtectedRoute from "./components/auth/ProtectedRoute.tsx";

import "./styles/1-global.css";
import "./styles/2-components.css";
import "./styles/3-Login.css";
import "./styles/4-Menu.css";
import "./styles/5-Home.css";
import "./styles/6-ContentPages.css";
import "./styles/7-AdminPages.css";
import "./styles/8-Profile.css";
import "./styles/9-Assesments.css";
import "./styles/10-Company.css";
import "./styles/11-Dashboards.css";
import "./styles/12-Internal.css";
import "./styles/13-Recruitment.css";
import "./styles/14-Feedbacks.css";
import "./styles/15-Gestao.css";
import "./styles/16-Projects.css";
import "./styles/17-Kanban.css";
import "./styles/18-MeetingRecords.css";
import "./styles/19-Tracking.css";
import "./styles/20-Brand.css";
import "./styles/21-Praises.css";
import "./styles/22-Inventario.css";
import "./styles/23-TarefasCeo.css";

const AppRouter: React.FC = () => {
  return (
    <AuthProvider>
      <Router>
        <Toaster
          position="top-right"
          toastOptions={{
            success: {
              style: {
                background: "#04a146",
                color: "white",
              },
            },
            error: {
              style: {
                background: "#c82333",
                color: "white",
              },
            },
          }}
        />
        <Routes>
          {/* Rotas públicas */}
          <Route path="/" element={<App />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/acompanhar" element={<Acompanhar />} />

          {/* Baseline (basta estar logado) */}
          <Route
            path="/home"
            element={
              <ProtectedRoute>
                <Home />
              </ProtectedRoute>
            }
          />
          <Route
            path="/perfil"
            element={
              <ProtectedRoute>
                <Perfil />
              </ProtectedRoute>
            }
          />

          {/* Conteúdo */}
          <Route
            path="/content/documentos"
            element={
              <ProtectedRoute permission="files.view">
                <Documentos />
              </ProtectedRoute>
            }
          />
          <Route
            path="/content/arquivos"
            element={
              <ProtectedRoute permission="archives.view">
                <Arquivos />
              </ProtectedRoute>
            }
          />
          <Route
            path="/content/midiassociais"
            element={
              <ProtectedRoute permission="social.view">
                <MidiasSociais />
              </ProtectedRoute>
            }
          />
          <Route
            path="/content/videos"
            element={
              <ProtectedRoute permission="videos.view">
                <Videos />
              </ProtectedRoute>
            }
          />
          <Route
            path="/content/faq"
            element={
              <ProtectedRoute permission="faq.view">
                <Faq />
              </ProtectedRoute>
            }
          />
          {/* Redirect da rota antiga para o padrão /content/* */}
          <Route path="/faq" element={<Navigate to="/content/faq" replace />} />
          <Route
            path="/content/courses"
            element={
              <ProtectedRoute permission="courses.view">
                <CoursesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/content/courses/:courseId"
            element={
              <ProtectedRoute permission="courses.view">
                <LessonPlayer />
              </ProtectedRoute>
            }
          />
          <Route
            path="/content/courses/:courseId/quiz"
            element={
              <ProtectedRoute permission="courses.view">
                <QuizPlayer />
              </ProtectedRoute>
            }
          />
          <Route
            path="/enneagram"
            element={
              <ProtectedRoute permission="enneagram.view">
                <EnneagramPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/perfil/enneagram-results"
            element={
              <ProtectedRoute permission="enneagram.view">
                <EnneagramResultsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/content/content-gestao"
            element={
              <ProtectedRoute permission="content_hub.view">
                <ContentGestao />
              </ProtectedRoute>
            }
          />
          <Route
            path="/content/avisos"
            element={
              <ProtectedRoute permission="notices.view">
                <MuralDeAvisos />
              </ProtectedRoute>
            }
          />

          {/* Área Interna */}
          <Route
            path="/internal/internal-gestao"
            element={
              <ProtectedRoute permission="internal_access">
                <InternalGestao />
              </ProtectedRoute>
            }
          />
          <Route
            path="/internal/meus-chamados"
            element={
              <ProtectedRoute permission="internal_access">
                <MeusChamados />
              </ProtectedRoute>
            }
          />
          <Route
            path="/internal/minhas-tarefas"
            element={
              <ProtectedRoute permission="internal_access">
                <MinhasTarefas />
              </ProtectedRoute>
            }
          />
          {/* Diretoria */}
          <Route
            path="/diretoria"
            element={
              <ProtectedRoute permission="tarefas_ceo.view">
                <DiretoriaGestao />
              </ProtectedRoute>
            }
          />
          <Route
            path="/diretoria/tarefas-ceo"
            element={
              <ProtectedRoute permission="tarefas_ceo.view">
                <TarefasCeo />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/elogios"
            element={
              <ProtectedRoute permission="praises.view">
                <PraiseWall />
              </ProtectedRoute>
            }
          />
          <Route
            path="/internal/empresa"
            element={
              <ProtectedRoute permission="internal_access">
                <Empresa />
              </ProtectedRoute>
            }
          />
          <Route
            path="/internal/meeting-records"
            element={
              <ProtectedRoute permission="meeting_records.view">
                <MeetingRecords />
              </ProtectedRoute>
            }
          />

          {/* Admin */}
          <Route
            path="/admin/logs"
            element={
              <ProtectedRoute permission="logs.view">
                <ActivityLogs />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/courses"
            element={
              <ProtectedRoute permission="courses.manage">
                <AdminCourses />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/courses/:courseId"
            element={
              <ProtectedRoute permission="courses.manage">
                <AdminCourseEditor />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/calendar"
            element={
              <ProtectedRoute permission="events.manage">
                <AdminCalendar />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/users"
            element={
              <ProtectedRoute permission="users.view">
                <AdminUsers />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/groups"
            element={
              <ProtectedRoute permission="groups.view">
                <GroupsManagement />
              </ProtectedRoute>
            }
          />
          {/* Dashboards foram centralizados nas Estatísticas — mantém links
              antigos válidos. */}
          <Route
            path="/admin/dashboards"
            element={<Navigate to="/admin/statistics?aba=eneagrama" replace />}
          />
          {/* RH consolidado no Admin — mantém links/bookmarks antigos válidos. */}
          <Route
            path="/admin/rh-gestao"
            element={<Navigate to="/admin/admin-gestao" replace />}
          />
          <Route
            path="/admin/feedbacks"
            element={
              <ProtectedRoute permission="feedbacks.view">
                <Feedbacks />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/admin-gestao"
            element={
              <ProtectedRoute
                anyOf={[
                  "users.view",
                  "groups.view",
                  "feedbacks.view",
                  "tickets.view",
                  "courses.manage",
                  "events.manage",
                  "analytics.view",
                  "logs.view",
                  "meeting_records.view",
                  "widget_tenants.view",
                  "projects.view",
                  "units.view",
                  "praises.view",
                  "it_assets.view",
                ]}
              >
                <AdminGestao />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/statistics"
            element={
              <ProtectedRoute permission="analytics.view">
                <AdminStatistics />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/inventario-ti"
            element={
              <ProtectedRoute permission="it_assets.view">
                <ITInventory />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/helpdesk"
            element={
              <ProtectedRoute permission="tickets.view">
                <HelpDeskKanban />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/widget-tenants"
            element={
              <ProtectedRoute permission="widget_tenants.view">
                <WidgetTenants />
              </ProtectedRoute>
            }
          />

          {/* Rota 404 */}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
        <SupportWidget />
      </Router>
    </AuthProvider>
  );
};

// O tema precisa valer no primeiro pixel. O ThemeProvider aplica a classe
// num efeito, que só roda DEPOIS da primeira renderização — e a tela de
// carregamento, que aparece justamente nesse instante, saía com as cores do
// tema claro para quem escolheu o escuro.
const temaInicial = safeStorage.get("theme") === "dark" ? "dark" : "light";
document.body.classList.add(`${temaInicial}-theme`);

const root = ReactDOM.createRoot(
  document.getElementById("root") as HTMLElement,
);

root.render(
  <React.Fragment>
    <ThemeProvider>
      {/* Quem pede "reduzir movimento" no sistema não vê as animações. */}
      <MotionConfig reducedMotion="user">
        <AppRouter />
      </MotionConfig>
    </ThemeProvider>
  </React.Fragment>,
);
