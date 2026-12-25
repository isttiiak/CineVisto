import { Plus, Compass, List, LayoutGrid, Rows3, CalendarClock, Moon, Trophy, Award, BarChart3, Settings as SettingsIcon, Download, BookmarkCheck, ListPlus, ClipboardPaste, ShieldCheck } from 'lucide-react';
import type { CommandItem } from '@/components/ui/command-palette';
import type { GoTo } from '@/hooks/useAppRoute';
import type { ViewMode } from '@/types';
import type { CustomListSummary } from './customLists';

interface Options {
  lists: CustomListSummary[];
  view: ViewMode;
  goTo: GoTo;
  setView: (view: ViewMode) => void;
  openList: (name: string) => void;      // '' = the whole watchlist
  newList: () => void;
  openTonight: () => void;
  openAdd: () => void;
  pasteList: () => void;
  exportBackup: () => void;
  openAnalytics: () => void;
  openSettings: () => void;
}

/** Everything the ⌘K palette can do, besides finding titles. */
export const paletteCommands = ({ lists, view, goTo, setView, openList, newList, openTonight, openAdd, pasteList, exportBackup, openAnalytics, openSettings }: Options): CommandItem[] => [
  ...lists.map<CommandItem>((l) => ({
    id: `list-${l.name}`,
    label: `Open list: ${l.name} (${l.count})`,
    group: 'Personal lists',
    keywords: 'personal sub watchlist collection',
    icon: <BookmarkCheck className="h-4 w-4" />,
    run: () => { goTo('/watchlist'); openList(l.name); },
  })),
  {
    id: 'new-list', label: 'New personal list', group: 'Personal lists', keywords: 'create vacation sub watchlist',
    icon: <ListPlus className="h-4 w-4" />, run: () => { goTo('/watchlist'); newList(); },
  },
  {
    id: 'tonight', label: 'What should I watch tonight? (Quick Pick / AI)', group: 'Actions', keywords: 'random roll picker time budget',
    icon: <Moon className="h-4 w-4" />, run: () => openTonight(),
  },
  {
    id: 'add', label: 'Add a movie or series', group: 'Actions', keywords: 'new create entry',
    icon: <Plus className="h-4 w-4" />, run: () => openAdd(),
  },
  {
    id: 'paste', label: 'Paste a list of titles', group: 'Actions', keywords: 'import bulk text',
    icon: <ClipboardPaste className="h-4 w-4" />, run: () => pasteList(),
  },
  {
    id: 'view', label: view === 'grid' ? 'Switch to List view' : 'Switch to Grid view', group: 'Actions', keywords: 'layout compact',
    icon: view === 'grid' ? <Rows3 className="h-4 w-4" /> : <LayoutGrid className="h-4 w-4" />,
    run: () => setView(view === 'grid' ? 'list' : 'grid'),
  },
  {
    id: 'export', label: 'Export JSON backup', group: 'Actions', keywords: 'download save backup',
    icon: <Download className="h-4 w-4" />, run: () => exportBackup(),
  },
  {
    id: 'tab-watchlist', label: 'Go to Watchlist', group: 'Navigate', keywords: 'home my list',
    icon: <List className="h-4 w-4" />, run: () => { goTo('/watchlist'); openList(''); },
  },
  {
    id: 'tab-discover', label: 'Go to Discover', group: 'Navigate', keywords: 'trending movies tv explore',
    icon: <Compass className="h-4 w-4" />, run: () => goTo('/discover', { discoverTab: 'trending' }),
  },
  {
    id: 'tab-top250', label: 'Open Top 250 Charts', group: 'Navigate', keywords: 'discover imdb letterboxd sight sound best films',
    icon: <Trophy className="h-4 w-4" />, run: () => goTo('/discover', { discoverTab: 'top' }),
  },
  {
    id: 'tab-awards', label: 'Open Awards (Oscars, Cannes, BAFTA, Globes, Emmys)', group: 'Navigate', keywords: 'awards oscars palme bafta golden globes emmy',
    icon: <Award className="h-4 w-4" />, run: () => goTo('/discover', { discoverTab: 'awards' }),
  },
  {
    id: 'tab-upcoming', label: 'Go to Upcoming (Schedule & Coming Soon)', group: 'Navigate', keywords: 'episodes calendar releases schedule',
    icon: <CalendarClock className="h-4 w-4" />, run: () => goTo('/discover', { discoverTab: 'upcoming', upcomingMode: 'schedule' }),
  },
  {
    id: 'analytics', label: 'Open Analytics & Wrapped', group: 'Navigate', keywords: 'stats profile share card wrapped',
    icon: <BarChart3 className="h-4 w-4" />, run: () => openAnalytics(),
  },
  {
    id: 'settings', label: 'Open Settings', group: 'Navigate', keywords: 'preferences ai backup privacy',
    icon: <SettingsIcon className="h-4 w-4" />, run: () => openSettings(),
  },
  {
    id: 'privacy', label: 'Privacy Policy & Terms', group: 'Navigate', keywords: 'legal terms privacy',
    icon: <ShieldCheck className="h-4 w-4" />, run: () => goTo('/privacy'),
  },
];
