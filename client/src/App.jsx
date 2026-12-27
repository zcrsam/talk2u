import { Routes, Route, Link } from 'react-router-dom'
import Home from './pages/Home'
import Setup from './pages/Setup'
import Search from './pages/Search'
import Chat from './pages/Chat'
import Guidelines from './pages/Guidelines'
import Connections from './pages/Connections'
import Settings from './pages/Settings'
import Profile from './pages/Profile'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/setup" element={<Setup />} />
      <Route path="/search" element={<Search />} />
      <Route path="/chat" element={<Chat />} />
      <Route path="/chat/:convoId" element={<Chat />} />
      <Route path="/connections" element={<Connections />} />
      <Route path="/settings" element={<Settings />} />
      <Route path="/profile" element={<Profile />} />
      <Route path="/guidelines" element={<Guidelines />} />
      <Route path="*" element={<Home />} />
    </Routes>
  )
}
