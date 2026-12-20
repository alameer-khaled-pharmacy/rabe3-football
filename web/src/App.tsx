import Splash from './components/Splash';
import CompetitionsList from './pages/CompetitionsList';
import CompetitionDetail from './pages/CompetitionDetail';
import WorldMatch from './pages/WorldMatch';
import WorldTeam from './pages/WorldTeam';
import { HashRouter, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import Home from './pages/Home';
import Login from './pages/Login';
import Teams from './pages/Teams';
import TeamDetail from './pages/TeamDetail';
import Tournaments from './pages/Tournaments';
import TournamentDetail from './pages/TournamentDetail';
import TodayMatches from './pages/TodayMatches';
import Matches from './pages/Matches';
import MatchDetail from './pages/MatchDetail';
import Profile from './pages/Profile';
import Admin from './pages/Admin';
import PlayerPage from './pages/PlayerPage';
import SearchPage from './pages/SearchPage';
import FanHome from './pages/FanHome';
import DrawPage from './pages/DrawPage';

export default function App() {
  return (
    <HashRouter>
      <Splash />
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route element={<Layout />}>
          <Route index element={<TodayMatches />} />
          <Route path="favorites" element={<FanHome />} />
          <Route path="manage" element={<Home />} />
          <Route path="teams" element={<Teams />} />
          <Route path="teams/:id" element={<TeamDetail />} />
          <Route path="competitions" element={<CompetitionsList kind="league" />} />
          <Route path="leagues" element={<CompetitionsList kind="league" />} />
          <Route path="competitions/:id" element={<CompetitionDetail />} />
          <Route path="match/:id" element={<WorldMatch />} />
          <Route path="team/:id" element={<WorldTeam />} />
          <Route path="my-tournaments" element={<Tournaments />} />
          <Route path="tournaments" element={<CompetitionsList kind="cup" />} />
          <Route path="tournaments/:id" element={<TournamentDetail />} />
          <Route path="tournaments/:id/draw" element={<DrawPage />} />
          <Route path="matches" element={<TodayMatches />} />
          <Route path="manage-matches" element={<Matches />} />
          <Route path="matches/:id" element={<MatchDetail />} />
          <Route path="players/:id" element={<PlayerPage />} />
          <Route path="search" element={<SearchPage />} />
          <Route path="profile" element={<Profile />} />
          <Route path="admin" element={<Admin />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
