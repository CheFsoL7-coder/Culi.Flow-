import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import type { Profile } from '../types';
import { useRows } from '../lib/store';
import { Card, Empty, Page } from '../ui/kit';

export function More({ profile }: { profile: Profile }) {
  const links: [string, string, string][] = [
    ['/safety', 'Food safety', 'Temperatures and cooling'],
    ['/checks', 'Checklists', 'All of this shift\'s lists'],
    ['/prep', 'Prep', 'Today and tomorrow'],
    ['/plates', 'Plate standards', 'Photos and quality checks'],
    ...(profile.addons.includes('cycleMenu') ? [['/menu', 'Cycle menu', 'Weekly menus'] as [string, string, string]] : []),
    ...(profile.addons.includes('testMeals') ? [['/test-meals', 'Test meals', 'Quality from the guest side'] as [string, string, string]] : []),
    ...(profile.addons.includes('events') ? [['/events', 'Events', 'Event sheets and pack lists'] as [string, string, string]] : []),
    ['/history', 'History', 'Every change, including deletions'],
    ['/settings', 'Settings', 'Kitchen, checklists, reports, backup'],
  ];
  return <Page title="Menu"><Card>{links.map(([to, name, hint]) => <Link key={to} to={to} className="row"><span className="flex-1"><span className="block font-medium">{name}</span><span className="text-sm text-mute">{hint}</span></span><ChevronRight size={18} className="text-mute" /></Link>)}</Card></Page>;
}

const NAMES: Record<string, string> = { profiles: 'settings', shifts: 'shift', entries: 'log entry', temps: 'temperature', cooling: 'cooling log', prep: 'prep', plates: 'plate', testMeals: 'test meal', events: 'event' };
export function History() {
  const rows = [...useRows('audit')].reverse().slice(0, 200);
  return (
    <Page title="History" sub="The last 200 changes on this device.">
      <Card><ul>{rows.map((r) => <li key={r.id} className="row"><span className="min-w-0 flex-1"><span className={r.action === 'deleted' ? 'text-warn' : ''}>{r.by} {r.action} {NAMES[r.what] ?? r.what}{r.label && `: ${r.label}`}</span>{r.action === 'changed' && r.before && <span className="block truncate text-sm text-mute">Changed {Object.keys(r.before).join(', ')}</span>}</span><span className="shrink-0 text-right text-xs text-mute">{new Date(r.at).toLocaleDateString()}<br />{new Date(r.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span></li>)}</ul>{!rows.length && <Empty>No changes yet.</Empty>}</Card>
    </Page>
  );
}
