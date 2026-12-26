import { Component, useEffect, useState, type ReactNode } from 'react';
import { HashRouter, MemoryRouter, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { ClipboardCheck, ChartColumn, Clock, Menu, NotebookPen } from 'lucide-react';
import type { Profile } from './types';
import { useProfile } from './lib/store';
import { PREVIEW } from './lib/share';
import { Welcome } from './pages/Welcome';
import { Now } from './pages/Now';
import { EntryForm, Log } from './pages/Log';
import { Checks } from './pages/Checks';
import { Safety } from './pages/Safety';
import { Prep } from './pages/Prep';
import { Close } from './pages/Close';
import { Review } from './pages/Review';
import { Plates } from './pages/Plates';
import { CycleMenuPage, Events, TestMeals } from './pages/Addons';
import { Settings } from './pages/Settings';
import { History, More } from './pages/More';

/** One broken screen shows a message instead of taking the whole app down. */
class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: unknown) { console.error(e); }
  render() {
    if (!this.state.failed) return this.props.children;
    return <div role="alert" className="mx-auto max-w-md p-6"><h1 className="text-xl font-bold">This screen hit a problem</h1><p className="my-3 text-soft">Your log is safe. Use the menu to go to another screen, or reload.</p><button className="btn btn-main" onClick={() => location.reload()}>Reload</button></div>;
  }
}

const NAV: [string, string, typeof Menu][] = [['/', 'Now', Clock], ['/log', 'Log', NotebookPen], ['/close', 'Close', ClipboardCheck], ['/review', 'Review', ChartColumn], ['/more', 'Menu', Menu]];

function Shell({ profile }: { profile: Profile }) {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    const target = hash && document.getElementById(hash.slice(1));
    if (target) target.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [pathname, hash]);
  return (
    <div className="lg:flex">
      <nav aria-label="Main" className="no-print fixed inset-x-0 bottom-0 z-10 flex border-t border-line bg-panel pb-[env(safe-area-inset-bottom)] lg:sticky lg:top-0 lg:h-dvh lg:w-48 lg:flex-col lg:gap-1 lg:border-r lg:border-t-0 lg:p-3">
        {NAV.map(([to, label, Icon]) => (
          <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `flex min-h-[56px] flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium lg:min-h-[44px] lg:flex-none lg:flex-row lg:justify-start lg:gap-3 lg:rounded-lg lg:px-3 lg:text-[15px] ${isActive ? 'text-tape lg:bg-raise' : 'text-soft'}`}><Icon size={22} aria-hidden />{label}</NavLink>
        ))}
      </nav>
      <main className="min-w-0 flex-1">
        {PREVIEW && <p className="bg-raise px-4 py-2 text-center text-sm text-soft">Preview only. Use made-up data: nothing here can be backed up.</p>}
        <Guard key={pathname}>
          <Routes>
            <Route path="/" element={<Now profile={profile} />} />
            <Route path="/log" element={<Log />} />
            <Route path="/log/new/:group?" element={<EntryForm key={pathname} profile={profile} />} />
            <Route path="/log/edit/:id" element={<EntryForm key={pathname} profile={profile} />} />
            <Route path="/checks" element={<Checks profile={profile} />} />
            <Route path="/safety" element={<Safety profile={profile} />} />
            <Route path="/prep" element={<Prep profile={profile} />} />
            <Route path="/close" element={<Close profile={profile} />} />
            <Route path="/shift/:id" element={<Close profile={profile} />} />
            <Route path="/review" element={<Review profile={profile} />} />
            <Route path="/plates" element={<Plates profile={profile} />} />
            <Route path="/menu" element={<CycleMenuPage profile={profile} />} />
            <Route path="/test-meals" element={<TestMeals profile={profile} />} />
            <Route path="/events" element={<Events profile={profile} />} />
            <Route path="/more" element={<More profile={profile} />} />
            <Route path="/history" element={<History />} />
            <Route path="/settings" element={<Settings profile={profile} />} />
            <Route path="*" element={<Now profile={profile} />} />
          </Routes>
        </Guard>
      </main>
    </div>
  );
}

function SaveAlert() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const show = (e: PromiseRejectionEvent) => { console.error(e.reason); setOn(true); };
    window.addEventListener('unhandledrejection', show);
    return () => window.removeEventListener('unhandledrejection', show);
  }, []);
  return on && <div role="alert" className="no-print fixed inset-x-3 top-3 z-20 flex items-center gap-3 rounded-xl bg-bad p-3 text-white"><span className="flex-1">That didn't save. Your phone may be low on storage. Save a backup, then try again.</span><button className="btn bg-black/30" onClick={() => setOn(false)}>OK</button></div>;
}

const Router = PREVIEW ? MemoryRouter : HashRouter;
export default function App() {
  const profile = useProfile();
  return <Guard><SaveAlert /><Router>{profile ? <Shell profile={profile} /> : <Welcome />}</Router></Guard>;
}
