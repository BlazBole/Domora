'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Eye,
  EyeOff,
  House,
  LayoutDashboard,
  ArrowDownLeft,
  ArrowUpRight,
  Repeat2,
  FolderClosed,
  ChartNoAxesCombined,
  SlidersHorizontal,
  Settings,
  Plus,
  Search,
  ChevronLeft,
  ChevronRight,
  Download,
  MoreHorizontal,
  X,
  LogOut,
  Menu,
  FileText,
  FileImage,
  Trash2,
  Pencil,
  ArrowRight,
  Check,
  ShieldCheck,
  Users,
  CalendarDays,
  Wallet,
  CircleHelp,
  FolderPlus,
  Upload,
  LoaderCircle,
} from 'lucide-react';
import { authClient } from '@/lib/auth-client';
import { folderDescendants } from '@/lib/domain';
import FamilyInsights from './family-insights';
type Category = {
  id: string;
  name: string;
  kind: string;
  color: string;
  budgetCents: number;
  parentId: string | null;
};
type Transaction = {
  id: string;
  title: string;
  amountCents: number;
  kind: string;
  status: string;
  date: string;
  categoryId: string;
  memberId: string;
  payer: string;
  notes: string;
};
type Folder = { id: string; name: string; parentId: string | null };
type Doc = {
  id: string;
  title: string;
  originalName: string;
  mime: string;
  size: number;
  notes: string;
  folderId: string;
  transactionId: string | null;
  expiresAt: string | null;
  createdAt: string;
};
type Recurring = {
  id: string;
  title: string;
  amountCents: number;
  kind: string;
  categoryId: string;
  frequency: string;
  nextDue: string;
  payer: string;
  memberId: string;
  amountMode: string;
  totalOccurrences: number | null;
  completedOccurrences: number;
  endDate: string | null;
  active: boolean;
  finished: boolean;
};
type Member = { id: string; name: string; color: string; archived: boolean };
type UserProfile = { id: string; name: string; email: string; role: string };
type Data = {
  environment: 'production' | 'development';
  inboxUrl?: string | null;
  user: UserProfile;
  household: { name: string };
  categories: Category[];
  transactions: Transaction[];
  folders: Folder[];
  documents: Doc[];
  recurring: Recurring[];
  members: Member[];
  audits: { id: string; actorId: string; action: string; target: string; createdAt: string }[];
};
type Editable = Partial<Transaction & Category & Folder & Doc & Recurring> & { role?: string };
type Modal = { kind: string; item?: Editable; income?: boolean };
const nav = [
  { id: 'overview', label: 'Pregled', icon: LayoutDashboard },
  { id: 'expenses', label: 'Stroški', icon: ArrowUpRight },
  { id: 'income', label: 'Prihodki', icon: ArrowDownLeft },
  { id: 'recurring', label: 'Obveznosti', icon: Repeat2 },
  { id: 'documents', label: 'Dokumenti', icon: FolderClosed },
  { id: 'statistics', label: 'Statistika', icon: ChartNoAxesCombined },
  { id: 'categories', label: 'Moje postavke', icon: SlidersHorizontal },
  { id: 'settings', label: 'Nastavitve', icon: Settings },
];
const currency = (n: number) =>
  new Intl.NumberFormat('sl-SI', { style: 'currency', currency: 'EUR' }).format(n / 100);
const humanDate = (d: string) =>
  new Date(d).toLocaleDateString('sl-SI', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
function localToday() {
  const p = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Ljubljana',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  return `${p.find((x) => x.type === 'year')?.value}-${p.find((x) => x.type === 'month')?.value}-${p.find((x) => x.type === 'day')?.value}`;
}
const amountValue = (n?: number) => (n === undefined ? '' : (n / 100).toFixed(2));
const roleName = (role: string) => (role === 'OWNER' ? 'Lastnik' : role === 'VIEWER' ? 'Samo ogled' : 'Član');
function treeLabel(items: { id: string; name: string; parentId: string | null }[], id: string) {
  let cur = items.find((x) => x.id === id);
  const names: string[] = [];
  const seen = new Set();
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    names.unshift(cur.name);
    cur = items.find((x) => x.id === cur!.parentId);
  }
  return names.join(' / ');
}
function Empty({
  title,
  detail,
  action,
  label,
  icon: Icon = Wallet,
}: {
  title: string;
  detail: string;
  action?: () => void;
  label?: string;
  icon?: typeof Wallet;
}) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <Icon size={27} />
      </span>
      <h3>{title}</h3>
      <p>{detail}</p>
      {action && (
        <button className="btn secondary" onClick={action}>
          <Plus size={16} />
          {label || 'Dodaj prvi vnos'}
        </button>
      )}
    </div>
  );
}
function Field({
  label,
  children,
  wide = false,
}: {
  label: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <label className={wide ? 'wide' : ''}>
      {label}
      {children}
    </label>
  );
}
function ModalBox({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement;
    const el = ref.current;
    (
      el?.querySelector<HTMLElement>('input:not([type=hidden]),select') ||
      el?.querySelector<HTMLElement>('button')
    )?.focus();
    const old = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') closeRef.current();
      if (e.key === 'Tab' && el) {
        const list = Array.from(
          el.querySelectorAll<HTMLElement>('button:not(:disabled),input,select,textarea,a[href]'),
        );
        const first = list[0],
          last = list[list.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    }
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('keydown', key);
      document.body.style.overflow = old;
      previous?.focus();
    };
  }, []);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" ref={ref}>
        <div className="modal-head">
          <h2 id="modal-title">{title}</h2>
          <button className="icon-btn" aria-label="Zapri obrazec" onClick={close}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
function Landscape() {
  return (
    <svg className="landscape13" viewBox="0 0 310 210" aria-hidden="true" fill="none">
      <circle cx="210" cy="93" r="77" fill="#c6e8ca" opacity=".14" />
      <circle cx="241" cy="54" r="22" fill="#fbda96" />
      <path d="M0 191Q56 123 126 145T310 95V210H0" fill="#559987" />
      <path d="M64 203Q180 123 310 141V210H64" fill="#8bc0a3" />
      <path d="M124 170V101L173 61L221 102V170Z" fill="#fbefce" />
      <path d="M221 102L173 61H234L281 102V170H221Z" fill="#bbd9bf" />
      <path d="M173 58H236L290 104H222Z" fill="#224c47" />
      <path d="M114 105L173 56L231 105" stroke="#173b39" strokeWidth="7" strokeLinejoin="round" />
      <path d="M240 151V119H262V151ZM157 170V130H183V170Z" fill="#32675c" />
      <circle cx="173" cy="101" r="10" fill="#efb25e" />
      <path d="M0 184Q55 156 156 170T310 155V210H0Z" fill="#164b42" />
      <path d="M156 170Q110 183 152 210H239Q166 190 183 170Z" fill="#e1cf9a" />
      {[90, 115, 284, 303].map((x, i) => (
        <g key={x} transform={'translate(' + x + ' ' + (i % 2 ? 124 : 100) + ')'}>
          <path d="M0 -34L-20 29H-12L-27 56H27L12 29H20Z" fill={i % 2 ? '#376f5a' : '#103d37'} />
          <path d="M0 9V76" stroke="#133d36" strokeWidth="4" />
        </g>
      ))}
      <path d="M79 54l8 5 9-7m12-16 7 4 7-5" stroke="#d4ead4" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export default function Dashboard() {
  const [period, setPeriod] = useState(6),
    [bar, setBar] = useState<number | null>(null),
    [hidden, setHidden] = useState(false);
  const [slice, setSlice] = useState<{ name: string; spent: number } | null>(null);
  const [palette, setPalette] = useState(false),
    [query, setQuery] = useState(''),
    [expiry, setExpiry] = useState('all');
  const [dropped, setDropped] = useState<File | null>(null),
    [dragging, setDragging] = useState(''),
    [over, setOver] = useState('');

  const [data, setData] = useState<Data | null>(null),
    [loadingError, setLoadingError] = useState('');
  const [section, setSection] = useState('overview'),
    [month, setMonth] = useState(localToday().slice(0, 7)),
    [search, setSearch] = useState(''),
    [categoryFilter, setCategoryFilter] = useState(''),
    [statusFilter, setStatusFilter] = useState(''),
    [folder, setFolder] = useState('all');
  const [modal, setModal] = useState<Modal | null>(null),
    [formKind, setFormKind] = useState('EXPENSE'),
    [mobileMenu, setMobileMenu] = useState(false),
    [busy, setBusy] = useState(false),
    [formError, setFormError] = useState(''),
    [toast, setToast] = useState('');
  const [sessions, setSessions] = useState<
    { token: string; userAgent?: string; createdAt: string; expiresAt: string }[]
  >([]);
  const [page, setPage] = useState(1),
    [memberFilter, setMemberFilter] = useState(''),
    [recurringFilter, setRecurringFilter] = useState('active');
  const [amountMode, setAmountMode] = useState('FIXED'),
    [frequency, setFrequency] = useState('MONTHLY');
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !modal) {
        e.preventDefault();
        setPalette((v) => !v);
      }
      if (e.key === 'Escape') setMobileMenu(false);
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [modal]);
  useEffect(() => {
    setQuery('');
  }, [palette]);
  useEffect(() => {
    setSlice(null);
    setBar(null);
  }, [month, section]);
  async function load() {
    const r = await fetch('/api/data', { cache: 'no-store' });
    if (r.status === 401) {
      location.replace('/login');
      return;
    }
    const v = await r.json();
    if (!r.ok) throw new Error(v.error || 'Podatkov ni mogoče naložiti.');
    setData(v);
  }
  useEffect(() => {
    load().catch((e) => setLoadingError(e.message));
  }, []);
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(''), 4500);
      return () => clearTimeout(t);
    }
  }, [toast]);
  useEffect(() => {
    setPage(1);
  }, [month, search, categoryFilter, statusFilter, section, memberFilter]);
  async function api(url: string, method = 'POST', body?: unknown) {
    const r = await fetch('/api/' + url, {
      method,
      headers: body instanceof FormData ? undefined : { 'Content-Type': 'application/json' },
      body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
    });
    const value = await r.json();
    if (!r.ok) {
      if (r.status === 401) location.assign('/login');
      throw new Error(value.error || 'Operacija ni uspela.');
    }
    return value;
  }
  function open(kind: string, item?: Editable, income = false) {
    setDropped(null);
    setFormError('');
    setFormKind(item?.kind || (income ? 'INCOME' : 'EXPENSE'));
    setAmountMode(item?.amountMode || 'FIXED');
    setFrequency(item?.frequency || 'MONTHLY');
    setModal({ kind, item, income });
  }
  function go(id: string) {
    setExpiry('all');
    setFolder('all');
    setSection(id);
    setSearch('');
    setCategoryFilter('');
    setStatusFilter('');
    setMemberFilter('');
    setMobileMenu(false);
  }
  async function remove(resource: string, id: string, title: string) {
    if (!confirm(`Želiš trajno izbrisati »${title}«?`)) return;
    setBusy(true);
    try {
      await api(resource + '/' + id, 'DELETE');
      await load();
      setToast('Zapis je izbrisan.');
    } catch (e) {
      setToast(e instanceof Error ? e.message : 'Brisanje ni uspelo.');
    } finally {
      setBusy(false);
    }
  }
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!modal || !data) return;
    setBusy(true);
    setFormError('');
    const f = new FormData(e.currentTarget);
    if (dropped && modal.kind === 'document' && !modal.item?.id) f.set('file', dropped);
    const obj = Object.fromEntries(f.entries()) as Record<string, string>;
    const id = modal.item?.id;
    try {
      switch (modal.kind) {
        case 'transaction':
          await api('transactions' + (id ? '/' + id : ''), id ? 'PATCH' : 'POST', { ...obj, kind: formKind });
          break;
        case 'category':
          await api('categories' + (id ? '/' + id : ''), id ? 'PATCH' : 'POST', {
            ...obj,
            kind: formKind,
            parentId: obj.parentId || null,
          });
          break;
        case 'folder':
          await api('folders' + (id ? '/' + id : ''), id ? 'PATCH' : 'POST', {
            ...obj,
            parentId: obj.parentId || null,
          });
          break;
        case 'document':
          if (id)
            await api('documents/' + id, 'PATCH', {
              ...obj,
              expiresAt: obj.expiresAt || null,
              transactionId: obj.transactionId || null,
            });
          else await api('documents', 'POST', f);
          break;
        case 'recurring':
          await api('recurring' + (id ? '/' + id : ''), id ? 'PATCH' : 'POST', {
            ...obj,
            kind: formKind,
            amountMode,
            frequency,
          });
          break;
        case 'pay':
          await api('pay/' + id, 'POST', { ...obj, due: modal.item?.nextDue?.slice(0, 10) });
          break;
        case 'member':
          await api('members' + (id ? '/' + id : ''), id ? 'PATCH' : 'POST', obj);
          break;
        case 'profile': {
          const r = await authClient.updateUser({ name: obj.name });
          if (r.error) throw new Error(r.error.message);
          break;
        }
        case 'password': {
          if (obj.newPassword !== obj.confirm) throw new Error('Novi gesli se ne ujemata.');
          const r = await authClient.changePassword({
            currentPassword: obj.currentPassword,
            newPassword: obj.newPassword,
            revokeOtherSessions: true,
          });
          if (r.error) throw new Error('Gesla ni mogoče spremeniti. Preveri trenutno geslo.');
          break;
        }
        case 'household':
          await api('household', 'PATCH', obj);
          break;
      }
      setModal(null);
      await load();
      setToast(modal.kind === 'document' ? 'Dokument je shranjen.' : 'Spremembe so shranjene.');
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Shranjevanje ni uspelo.');
    } finally {
      setBusy(false);
    }
  }
  const view = useMemo(() => {
    if (!data) return null;
    const monthly = data.transactions.filter((t) => t.date.startsWith(month));
    const paid = monthly.filter((t) => t.status === 'PAID');
    const income = paid.filter((t) => t.kind === 'INCOME').reduce((s, t) => s + t.amountCents, 0),
      expense = paid.filter((t) => t.kind === 'EXPENSE').reduce((s, t) => s + t.amountCents, 0);
    const roots = data.categories.filter((c) => !c.parentId && c.kind === 'EXPENSE');
    const breakdown = roots
      .map((c) => {
        const ids = folderDescendants(data.categories, c.id);
        return {
          ...c,
          spent: paid
            .filter((t) => t.kind === 'EXPENSE' && ids.has(t.categoryId))
            .reduce((s, t) => s + t.amountCents, 0),
        };
      })
      .sort((a, b) => b.spent - a.spent);
    const series = Array.from({ length: period }, (_, i) => {
      const d = new Date(month + '-01T00:00:00Z');
      d.setUTCMonth(d.getUTCMonth() - period + 1 + i);
      const key = d.toISOString().slice(0, 7);
      const ts = data.transactions.filter((t) => t.status === 'PAID' && t.date.startsWith(key));
      return {
        month: key,
        label: d.toLocaleDateString('sl-SI', { month: 'short', timeZone: 'UTC' }),
        income: ts.filter((t) => t.kind === 'INCOME').reduce((s, t) => s + t.amountCents, 0),
        expense: ts.filter((t) => t.kind === 'EXPENSE').reduce((s, t) => s + t.amountCents, 0),
      };
    });
    return { monthly, paid, income, expense, breakdown, series };
  }, [data, month, period]);
  if (!data || !view)
    return (
      <div className="loading-screen">
        <span className="brand">
          <House /> domora.
        </span>
        {loadingError ? (
          <>
            <p role="alert">{loadingError}</p>
            <button className="btn secondary" onClick={() => location.reload()}>
              Poskusi ponovno
            </button>
          </>
        ) : (
          <>
            <LoaderCircle className="spin" />
            <p>Pripravljamo tvoj pregled …</p>
          </>
        )}
      </div>
    );
  const canWrite = data.user.role !== 'VIEWER',
    owner = data.user.role === 'OWNER';
  const title = nav.find((n) => n.id === section)?.label || 'Pregled';
  const dateLabel = new Date(month + '-01T00:00:00Z').toLocaleDateString('sl-SI', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const cName = (id: string) => treeLabel(data.categories, id);
  const listKind = section === 'income' ? 'INCOME' : 'EXPENSE';
  const memberName = (id: string) => data.members.find((m) => m.id === id)?.name || 'Neznan član';
  const activeMembers = data.members.filter((m) => !m.archived);
  const memberOptions = (selected?: string) =>
    data.members
      .filter((m) => !m.archived || m.id === selected)
      .map((m) => (
        <option key={m.id} value={m.id}>
          {m.name}
          {m.archived ? ' (arhiviran)' : ''}
        </option>
      ));
  async function memberState(m: Member) {
    setBusy(true);
    try {
      await api('members/' + m.id, 'PATCH', { archived: !m.archived });
      await load();
      setToast(m.archived ? 'Član je znova aktiven.' : 'Član je arhiviran; zgodovina je ohranjena.');
    } catch (e) {
      setToast(e instanceof Error ? e.message : 'Sprememba ni uspela.');
    } finally {
      setBusy(false);
    }
  }
  async function recurringState(r: Recurring) {
    setBusy(true);
    try {
      await api('recurring/' + r.id + '/state', 'PATCH', { active: !r.active });
      await load();
    } catch (e) {
      setToast(e instanceof Error ? e.message : 'Sprememba ni uspela.');
    } finally {
      setBusy(false);
    }
  }
  async function skip(r: Recurring) {
    if (!confirm('Preskoči ta rok brez finančnega vnosa?')) return;
    setBusy(true);
    try {
      await api('skip/' + r.id, 'POST', { due: r.nextDue.slice(0, 10) });
      await load();
      setToast('Rok je preskočen.');
    } catch (e) {
      setToast(e instanceof Error ? e.message : 'Sprememba ni uspela.');
    } finally {
      setBusy(false);
    }
  }
  const filterIds = categoryFilter ? folderDescendants(data.categories, categoryFilter) : null;
  const transactions = view.monthly.filter(
    (t) =>
      t.kind === listKind &&
      (!memberFilter || t.memberId === memberFilter) &&
      (!filterIds || filterIds.has(t.categoryId)) &&
      (!statusFilter || t.status === statusFilter) &&
      `${t.title} ${t.notes} ${memberName(t.memberId)} ${cName(t.categoryId)}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const selectedFolderIds = folder === 'all' ? null : folderDescendants(data.folders, folder);
  const documents = data.documents.filter(
    (d) =>
      (expiry === 'all' ||
        (d.expiresAt &&
          (expiry === 'past'
            ? d.expiresAt.slice(0, 10) < localToday()
            : d.expiresAt.slice(0, 10) >= localToday() &&
              Date.parse(d.expiresAt) < Date.now() + 30 * 86400000))) &&
      (!selectedFolderIds || selectedFolderIds.has(d.folderId)) &&
      `${d.title} ${d.originalName} ${d.notes} ${treeLabel(data.folders, d.folderId)}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const upcoming = data.recurring.filter((r) => r.active && !r.finished).slice(0, 5);
  const expiring = data.documents.filter(
    (d) =>
      d.expiresAt &&
      d.expiresAt.slice(0, 10) >= localToday() &&
      new Date(d.expiresAt).getTime() < Date.now() + 30 * 86400000,
  );
  const modalTitle = modal
    ? {
        transaction: modal.item?.id ? 'Uredi vnos' : formKind === 'INCOME' ? 'Nov prihodek' : 'Nov strošek',
        category: modal.item?.id ? 'Uredi postavko' : 'Nova postavka',
        folder: modal.item?.id ? 'Uredi mapo' : 'Nova mapa',
        document: modal.item?.id ? 'Uredi dokument' : 'Dodaj dokument',
        recurring: modal.item?.id ? 'Uredi predlogo' : 'Nova obveznost ali ponovitev',
        pay: modal.item?.kind === 'INCOME' ? 'Zabeleži prejem' : 'Zabeleži plačilo',
        member: modal.item?.id ? 'Uredi družinskega člana' : 'Dodaj družinskega člana',
        profile: 'Uredi profil',
        password: 'Spremeni geslo',
        household: 'Ime gospodinjstva',
      }[modal.kind] || 'Uredi'
    : '';
  function moveMonth(by: number) {
    const d = new Date(month + '-01T00:00:00Z');
    d.setUTCMonth(d.getUTCMonth() + by);
    setMonth(d.toISOString().slice(0, 7));
  }
  const cash = (v: number) => (hidden ? '•••• €' : currency(v));
  const pending = view.monthly.reduce(
    (n, t) => n + (t.kind === 'EXPENSE' && t.status === 'PENDING' ? t.amountCents : 0),
    0,
  );
  const high = Math.max(...view.series.flatMap((s) => [s.income, s.expense]));
  const magnitude = 10 ** Math.floor(Math.log10(Math.max(1, high / 4)));
  const step =
    [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5, 8, 9, 10]
      .map((v) => Math.max(1, Math.round(v * magnitude)))
      .find((v) => 4 * v >= high) ?? Math.ceil(high / 4);
  const maximum = high ? step * 4 : 0;
  const hovered = bar === null ? null : view.series[bar];
  const parts = view.breakdown.filter((c) => c.spent > 0);
  const slices = parts
    .slice(0, parts.length > 4 ? 3 : 4)
    .map(({ id, name, color, spent }) => ({ id, name, color, spent }));
  if (parts.length > 4)
    slices.push({
      id: '',
      name: 'Ostalo',
      color: '#b3bccb',
      spent: parts.slice(3).reduce((n, c) => n + c.spent, 0),
    });
  let offset = 0;
  const gradient = slices
    .map((c) => {
      const start = offset;
      offset += (c.spent / view.expense) * 100;
      return c.color + ' ' + start + '% ' + offset + '%';
    })
    .join(',');
  function visit(t: Transaction) {
    setPalette(false);
    setMonth(t.date.slice(0, 7));
    go(t.kind === 'INCOME' ? 'income' : 'expenses');
    setSearch(t.title);
  }
  function visitDoc(d: Doc) {
    setPalette(false);
    go('documents');
    setFolder(d.folderId);
    setSearch(d.title);
    setExpiry('all');
  }
  const agenda = [
    ...upcoming.map((r) => ({
      id: r.id,
      day: r.nextDue.slice(0, 10),
      title: r.title,
      detail:
        (r.kind === 'INCOME' ? 'Prejem' : 'Plačilo') +
        ' · ' +
        (r.amountCents ? cash(r.amountCents) : 'Po vnosu'),
      action: () => (canWrite ? open('pay', r) : go('recurring')),
    })),
    ...expiring.map((d) => ({
      id: d.id,
      day: d.expiresAt!.slice(0, 10),
      title: d.title,
      detail: 'Dokument poteče',
      action: () => visitDoc(d),
    })),
  ]
    .sort((a, b) => a.day.localeCompare(b.day))
    .slice(0, 5);
  const normalize = (s: string) =>
    s
      .toLocaleLowerCase('sl')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  const results = palette
    ? [
        ...nav
          .filter((n) => normalize(n.label).includes(normalize(query)))
          .map((n) => ({
            id: n.id,
            title: n.label,
            detail: 'Odpri stran',
            action: () => {
              setPalette(false);
              go(n.id);
            },
          })),
        ...data.documents
          .filter((d) => normalize(d.title + ' ' + d.originalName + ' ' + d.notes).includes(normalize(query)))
          .slice(0, 6)
          .map((d) => ({
            id: d.id,
            title: d.title,
            detail: 'Dokument · ' + treeLabel(data.folders, d.folderId),
            action: () => visitDoc(d),
          })),
        ...data.transactions
          .filter((t) =>
            normalize([t.title, t.notes, cName(t.categoryId), memberName(t.memberId)].join(' ')).includes(
              normalize(query),
            ),
          )
          .slice(0, 8)
          .map((t) => ({
            id: t.id,
            title: t.title,
            detail: humanDate(t.date) + ' · ' + memberName(t.memberId) + ' · ' + cash(t.amountCents),
            action: () => visit(t),
          })),
      ]
    : [];
  function takeFiles(files: FileList) {
    setOver('');
    if (!canWrite || busy) return;
    if (files.length !== 1) {
      setToast('Izberi eno datoteko naenkrat.');
      return;
    }
    const file = files[0];
    if (!file.size || file.size > 20 * 1024 * 1024 || !/\.(pdf|png|jpe?g|webp)$/i.test(file.name)) {
      setToast('Izberi PDF, JPG, PNG ali WebP do 20 MB.');
      return;
    }
    open('document', { title: file.name.replace(/\.[^.]+$/, '').slice(0, 120) });
    setDropped(file);
  }
  async function moveDoc(id: string, target: string) {
    setOver('');
    setDragging('');
    const doc = data?.documents.find((d) => d.id === id);
    if (!doc || !canWrite || busy || doc.folderId === target) return;
    setBusy(true);
    try {
      await api('documents/' + id, 'PATCH', {
        folderId: target,
        title: doc.title,
        notes: doc.notes || '',
        expiresAt: doc.expiresAt?.slice(0, 10) || null,
        transactionId: doc.transactionId,
      });
      await load();
      setToast('Premaknjeno v mapo ' + treeLabel(data!.folders, target) + '.');
    } catch (e) {
      setToast(e instanceof Error ? e.message : 'Premik ni uspel.');
    } finally {
      setBusy(false);
    }
  }

  const transactionRows = (rows: Transaction[]) => (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>Vnos</th>
            <th>Postavka</th>
            <th>Datum</th>
            <th>Status</th>
            <th className="right">Znesek</th>
            <th>
              <span className="sr-only">Dejanja</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((t) => (
            <tr key={t.id}>
              <td>
                <div className="cell-title">
                  <span className={'mini-icon ' + (t.kind === 'INCOME' ? 'mint' : 'sand')}>
                    {t.kind === 'INCOME' ? <ArrowDownLeft size={17} /> : <ArrowUpRight size={17} />}
                  </span>
                  <div>
                    <strong>{t.title}</strong>
                    <small>
                      {memberName(t.memberId)}
                      {data.documents.some((d) => d.transactionId === t.id) && ' · priponka'}
                    </small>
                  </div>
                </div>
              </td>
              <td>
                <span className="category-label">
                  <i style={{ background: data.categories.find((c) => c.id === t.categoryId)?.color }} />
                  {cName(t.categoryId)}
                </span>
              </td>
              <td className="nowrap">{humanDate(t.date)}</td>
              <td>
                <span className={'badge ' + (t.status === 'PAID' ? 'paid' : 'pending')}>
                  {t.status === 'PAID' ? (t.kind === 'INCOME' ? 'Prejeto' : 'Plačano') : 'Predvideno'}
                </span>
              </td>
              <td className={'money right ' + (t.kind === 'INCOME' ? 'positive' : '')}>
                {t.kind === 'INCOME' ? '+' : '−'}
                {currency(t.amountCents)}
              </td>
              <td>
                {canWrite && (
                  <div className="row-actions">
                    <button
                      className="icon-btn"
                      title="Uredi vnos"
                      aria-label={'Uredi ' + t.title}
                      onClick={() => open('transaction', t)}
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      className="icon-btn"
                      title="Priloži račun"
                      aria-label={'Priloži račun za ' + t.title}
                      onClick={() => open('document', { transactionId: t.id, title: t.title })}
                    >
                      <Upload size={15} />
                    </button>
                    <button
                      className="icon-btn danger"
                      disabled={busy}
                      title="Izbriši"
                      aria-label={'Izbriši ' + t.title}
                      onClick={() => remove('transactions', t.id, t.title)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  return (
    <div className="app-shell">
      {mobileMenu && <div className="sidebar-scrim" onClick={() => setMobileMenu(false)} />}
      <aside className={'sidebar ' + (mobileMenu ? 'is-open' : '')}>
        <a className="brand" href="/">
          <span className="brand-icon">
            <House size={22} />
          </span>
          domora<span className="brand-dot">.</span>
        </a>
        <div className="household-chip">
          <span className="home-avatar">
            <House size={18} />
          </span>
          <div>
            <strong>{data.household.name}</strong>
            <small>Naš prostor</small>
          </div>
        </div>
        <span className="nav-label">TVOJ DOM</span>
        <nav>
          {nav.map((n) => (
            <button key={n.id} className={section === n.id ? 'active' : ''} onClick={() => go(n.id)}>
              <n.icon size={19} />
              {n.label}
              {n.id === 'documents' && <span className="nav-count">{data.documents.length}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="private-note">
            <ShieldCheck size={18} />
            <span>Zasebno. Urejeno. Tvoje.</span>
          </div>
          <div className="user-chip">
            <span className="avatar">{data.user.name.slice(0, 1).toUpperCase()}</span>
            <button onClick={() => go('settings')}>
              <strong>{data.user.name}</strong>
              <small>{roleName(data.user.role)}</small>
            </button>
            <button
              className="icon-btn"
              title="Odjava"
              aria-label="Odjava"
              onClick={async () => {
                await authClient.signOut();
                location.assign('/login');
              }}
            >
              <LogOut size={17} />
              <span>Odjava</span>
            </button>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="icon-btn mobile-only"
              aria-label="Odpri meni"
              onClick={() => setMobileMenu(true)}
            >
              <Menu size={22} />
            </button>
            <House size={15} />
            <span>Moj dom</span>
            <ChevronRight size={13} />
            <strong>{title}</strong>
          </div>
          <div className="topbar-right">
            <button className="find13" aria-label="Hitro iskanje" onClick={() => setPalette(true)}>
              <Search size={16} />
              <span>Išči po Domori</span>
              <kbd>Ctrl K</kbd>
            </button>
            <span
              className={'local-badge ' + (data.environment === 'development' ? 'development-badge' : '')}
            >
              <i />
              {data.environment === 'development' ? 'RAZVOJ' : 'Domora · produkcija'}
            </span>
            {data.environment === 'development' && data.inboxUrl && (
              <a className="text-action" href={data.inboxUrl} target="_blank" rel="noreferrer">
                Testna pošta
              </a>
            )}
            <button className="avatar small" title="Moj profil" onClick={() => go('settings')}>
              {data.user.name.slice(0, 1).toUpperCase()}
            </button>
          </div>
        </header>
        <main className="content" key={section}>
          <div className="page-heading">
            <div>
              <span className="eyebrow">
                {section === 'overview'
                  ? 'MESEČNI PREGLED'
                  : section === 'documents'
                    ? 'POMEMBNO, NA ENEM MESTU'
                    : 'MOJ DOM'}
              </span>
              <h1>
                {section === 'overview' ? `Živjo, ${data.user.name.split(' ')[0]}.` : title}
                <span className="heading-dot"></span>
              </h1>
              <p>
                {
                  (
                    {
                      overview: data.household.name + ' · ' + dateLabel,
                      expenses: 'Vsak strošek na svojem mestu.',
                      income: 'Spremljaj, kaj prihaja v tvoj dom.',
                      recurring: 'Roki, spremenljivi zneski in obroki. Po tvojem ritmu.',
                      documents: 'Dovoljenja, računi in garancije. Točno tam, kjer jih potrebuješ.',
                      statistics: 'Poglej širšo sliko svojih financ.',
                      categories: 'Tvoje življenje, tvoje postavke. Prilagodi si jih.',
                      settings: 'Skupni račun, družinski člani in varnost.',
                    } as Record<string, string>
                  )[section]
                }
              </p>
            </div>
            <div className="heading-actions">
              {section === 'overview' && canWrite && (
                <button
                  className="btn secondary quick13"
                  onClick={() => open('transaction', undefined, true)}
                >
                  <ArrowDownLeft size={17} />
                  Prihodek
                </button>
              )}
              {!['documents', 'categories', 'settings', 'recurring'].includes(section) && (
                <div className="month-picker">
                  <button className="icon-btn" aria-label="Prejšnji mesec" onClick={() => moveMonth(-1)}>
                    <ChevronLeft size={17} />
                  </button>
                  <input
                    aria-label="Izberi mesec"
                    type="month"
                    min="1900-01"
                    max="2200-12"
                    value={month}
                    onChange={(e) => {
                      if (e.target.value) setMonth(e.target.value);
                    }}
                  />
                  <button className="icon-btn" aria-label="Naslednji mesec" onClick={() => moveMonth(1)}>
                    <ChevronRight size={17} />
                  </button>
                </div>
              )}
              {canWrite && (
                <button
                  className="btn primary"
                  onClick={() =>
                    open(
                      section === 'documents'
                        ? 'document'
                        : section === 'categories'
                          ? 'category'
                          : section === 'recurring'
                            ? 'recurring'
                            : 'transaction',
                      undefined,
                      section === 'income',
                    )
                  }
                >
                  <Plus size={18} />
                  {section === 'documents'
                    ? 'Dodaj dokument'
                    : section === 'categories'
                      ? 'Nova postavka'
                      : section === 'recurring'
                        ? 'Nova predloga'
                        : section === 'income'
                          ? 'Dodaj prihodek'
                          : 'Dodaj strošek'}
                </button>
              )}
            </div>
          </div>
          {section === 'overview' && (
            <>
              <section className="summary13" key={month}>
                <div className="hero13">
                  <Landscape />
                  <div className="hero-label">
                    Mesečni preostanek{' '}
                    <button
                      title={hidden ? 'Pokaži zneske' : 'Skrij zneske'}
                      aria-label={hidden ? 'Pokaži zneske' : 'Skrij zneske'}
                      onClick={() => setHidden(!hidden)}
                    >
                      {hidden ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                  <strong>{cash(view.income - view.expense)}</strong>
                  <div className="forecast13">
                    Po predvidenih stroških <b>{cash(view.income - view.expense - pending)}</b>
                  </div>
                </div>
                <div className="totals13">
                  {(
                    [
                      ['Prihodki', view.income, ArrowDownLeft, 'in', 'income'],
                      ['Stroški', view.expense, ArrowUpRight, 'out', 'expenses'],
                      ['Še neplačano', pending, CalendarDays, 'due', 'expenses'],
                    ] as const
                  ).map(([label, value, Icon, tone, dest]) => (
                    <button
                      key={tone}
                      onClick={() => {
                        go(dest);
                        setStatusFilter(tone === 'due' ? 'PENDING' : 'PAID');
                      }}
                    >
                      <span className={'pict13 ' + tone}>
                        <Icon size={20} />
                      </span>
                      <span>{label}</span>
                      <b>{cash(value)}</b>
                      <ChevronRight size={16} />
                    </button>
                  ))}
                </div>
              </section>
              <div className="board13">
                <section className="panel trend13">
                  <div className="panel-heading">
                    <div>
                      <h2>Denarni tok</h2>
                      <p>
                        {period === 6 ? '6 mesecev' : '12 mesecev'} ·{' '}
                        {new Date(view.series[0].month + '-01T00:00:00Z').toLocaleDateString('sl-SI', {
                          month: 'short',
                          year: 'numeric',
                          timeZone: 'UTC',
                        })}{' '}
                        –{' '}
                        {new Date(month + '-01T00:00:00Z').toLocaleDateString('sl-SI', {
                          month: 'short',
                          year: 'numeric',
                          timeZone: 'UTC',
                        })}
                      </p>
                    </div>
                    <div className="toggle13">
                      {[6, 12].map((n) => (
                        <button
                          key={n}
                          aria-pressed={period === n}
                          onClick={() => {
                            setPeriod(n);
                            setBar(null);
                          }}
                        >
                          {n} mes.
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="key13">
                    <span>Prihodki</span>
                    <span>Stroški</span>
                  </div>
                  {maximum > 0 ? (
                    <div className="plot13">
                      {[1, 0.75, 0.5, 0.25, 0].map((x) => (
                        <div key={x} className="guide13" style={{ top: (1 - x) * 100 + '%' }}>
                          <span>
                            {hidden
                              ? '••'
                              : new Intl.NumberFormat('sl-SI', {
                                  maximumFractionDigits: 2,
                                  notation: 'compact',
                                }).format((maximum * x) / 100)}
                          </span>
                        </div>
                      ))}
                      {view.series.map((s, i) => (
                        <button
                          key={s.month}
                          className="bar13"
                          aria-label={
                            s.month + ' · prihodki ' + cash(s.income) + ' · stroški ' + cash(s.expense)
                          }
                          onFocus={() => setBar(i)}
                          onBlur={() => setBar(null)}
                          onMouseEnter={() => setBar(i)}
                          onMouseLeave={() => setBar(null)}
                          onClick={() => {
                            setMonth(s.month);
                            setBar(null);
                          }}
                        >
                          <i style={{ height: (s.income / maximum) * 100 + '%' }} />
                          <i style={{ height: (s.expense / maximum) * 100 + '%' }} />
                          <span>{period === 12 ? s.label.slice(0, 1) : s.label.replace('.', '')}</span>
                        </button>
                      ))}
                      {hovered && (
                        <div
                          className="hint13"
                          style={{
                            left:
                              'clamp(0px, calc(' + ((bar! + 0.5) / period) * 100 + '% - 86px), 100% - 174px)',
                          }}
                        >
                          <strong>
                            {hovered.label} {hovered.month.slice(0, 4)}
                          </strong>
                          <div>
                            Prihodki <b>{cash(hovered.income)}</b>
                          </div>
                          <div>
                            Stroški <b>{cash(hovered.expense)}</b>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <Empty
                      title="Začni s prvim vnosom"
                      detail="Graf bo primerjal prejete prihodke in plačane stroške."
                      action={canWrite ? () => open('transaction', undefined, true) : undefined}
                      label="Dodaj prihodek"
                    />
                  )}
                </section>
                <section className="panel spend13">
                  <div className="panel-heading">
                    <div>
                      <h2>Poraba po postavkah</h2>
                      <p>{dateLabel}</p>
                    </div>
                    <button
                      className="icon-btn"
                      aria-label="Odpri statistiko"
                      onClick={() => go('statistics')}
                    >
                      <ArrowRight size={19} />
                    </button>
                  </div>
                  {view.expense ? (
                    <>
                      <div className="donut13" style={{ background: 'conic-gradient(' + gradient + ')' }}>
                        <div>
                          <small>{slice?.name || 'Skupaj'}</small>
                          <strong>
                            {slice
                              ? Math.round((slice.spent / view.expense) * 100) + ' %'
                              : cash(view.expense)}
                          </strong>
                        </div>
                      </div>
                      <div className="keys13">
                        {slices.map((c) => (
                          <button
                            key={c.id}
                            onMouseEnter={() => setSlice(c)}
                            onMouseLeave={() => setSlice(null)}
                            onFocus={() => setSlice(c)}
                            onBlur={() => setSlice(null)}
                            onClick={() => {
                              go(c.id ? 'expenses' : 'statistics');
                              setCategoryFilter(c.id);
                              setStatusFilter('PAID');
                              setSlice(null);
                            }}
                          >
                            <i style={{ background: c.color }} />
                            <span>{c.name}</span>
                            <b>{cash(c.spent)}</b>
                          </button>
                        ))}
                      </div>
                    </>
                  ) : (
                    <Empty
                      title="Še brez plačanih stroškov"
                      detail="Izberi drug mesec ali dodaj prvi strošek."
                      action={canWrite ? () => open('transaction') : undefined}
                      label="Dodaj strošek"
                    />
                  )}
                </section>
                <section className="panel recent13">
                  <div className="panel-heading">
                    <div>
                      <h2>Zadnji vnosi</h2>
                      <p>{dateLabel}</p>
                    </div>
                    <button className="text-action" onClick={() => setPalette(true)}>
                      Poišči vnos <Search size={15} />
                    </button>
                  </div>
                  {view.monthly.length ? (
                    view.monthly.slice(0, 5).map((t) => (
                      <button key={t.id} className="line13" onClick={() => visit(t)}>
                        <span className={'pict13 ' + (t.kind === 'INCOME' ? 'in' : 'out')}>
                          {t.kind === 'INCOME' ? <ArrowDownLeft size={18} /> : <ArrowUpRight size={18} />}
                        </span>
                        <span>
                          <b>{t.title}</b>
                          <small>
                            {memberName(t.memberId)} · {cName(t.categoryId)}
                          </small>
                        </span>
                        <span className="date13">{humanDate(t.date)}</span>
                        <strong className={t.kind === 'INCOME' ? 'positive' : ''}>
                          {t.kind === 'INCOME' ? '+' : '−'}
                          {cash(t.amountCents)}
                          {t.status === 'PENDING' && <small>Predvideno</small>}
                        </strong>
                      </button>
                    ))
                  ) : (
                    <Empty
                      title="Ni vnosov za ta mesec"
                      detail="Dodaj strošek ali prihodek za izbrano obdobje."
                    />
                  )}
                </section>
                <section className="panel agenda13">
                  <div className="panel-heading">
                    <div>
                      <h2>Prihajajoči roki</h2>
                      <p>Obveznosti in veljavnost dokumentov</p>
                    </div>
                    <button aria-label="Vse obveznosti" className="icon-btn" onClick={() => go('recurring')}>
                      <ArrowRight size={18} />
                    </button>
                  </div>
                  {agenda.length ? (
                    agenda.map((a) => (
                      <button key={a.id} className="line13" onClick={a.action}>
                        <span className={'cal13 ' + (a.day < localToday() ? 'late' : '')}>
                          <b>{a.day.slice(8, 10)}</b>
                          {new Date(a.day)
                            .toLocaleDateString('sl-SI', { month: 'short', timeZone: 'UTC' })
                            .replace('.', '')}
                        </span>
                        <span>
                          <b>{a.title}</b>
                          <small>
                            {a.day < localToday() ? 'Zamuda · ' : a.day === localToday() ? 'Danes · ' : ''}
                            {a.detail}
                          </small>
                        </span>
                        <ChevronRight size={16} />
                      </button>
                    ))
                  ) : (
                    <Empty
                      icon={CalendarDays}
                      title="Ni odprtih rokov"
                      detail="Dodaj obveznost ali dokument z datumom poteka."
                      action={canWrite ? () => open('recurring') : undefined}
                      label="Nova obveznost"
                    />
                  )}
                </section>
              </div>
              {!hidden && (
                <FamilyInsights
                  compact
                  members={data.members}
                  entries={view.monthly}
                  sourceName={cName}
                  period={dateLabel}
                  onAddMember={canWrite ? () => open('member') : undefined}
                />
              )}
              <p className="footnote">
                <CircleHelp size={14} /> Preostanek je razlika med prejetimi prihodki in plačanimi stroški.
                Napoved dodatno odšteje neplačane vnose izbranega meseca.
              </p>
            </>
          )}

          {(section === 'expenses' || section === 'income') && (
            <>
              <div className="inline-summary">
                <span>{dateLabel}</span>
                <strong>
                  {currency(
                    transactions.filter((t) => t.status === 'PAID').reduce((s, t) => s + t.amountCents, 0),
                  )}
                </strong>
                <small>plačanih {section === 'income' ? 'prihodkov' : 'stroškov'} po izbranih filtrih</small>
              </div>
              <section className="panel">
                <div className="filters">
                  <div className="search-field">
                    <Search size={17} />
                    <input
                      aria-label="Išči vnose"
                      placeholder="Poišči naziv, opombo, plačnika …"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                  </div>
                  <select
                    aria-label="Filter postavke"
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                  >
                    <option value="">Vse postavke</option>
                    {data.categories
                      .filter((c) => c.kind === listKind)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {cName(c.id)}
                        </option>
                      ))}
                  </select>
                  <select
                    aria-label="Filter člana"
                    value={memberFilter}
                    onChange={(e) => setMemberFilter(e.target.value)}
                  >
                    <option value="">Vsi člani</option>
                    {data.members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                        {m.archived ? ' (arhiviran)' : ''}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Filter statusa"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                  >
                    <option value="">Vsi statusi</option>
                    <option value="PAID">Plačano</option>
                    <option value="PENDING">Predvideno</option>
                  </select>
                  <a className="btn subtle" href="/api/export" title="Izvozi vse transakcije">
                    <Download size={16} /> Vsi vnosi CSV
                  </a>
                </div>
                {transactions.length ? (
                  transactionRows(transactions.slice((page - 1) * 15, page * 15))
                ) : (
                  <Empty
                    title="Ni vnosov za ta izbor"
                    detail="Spremeni mesec ali filtre oziroma dodaj nov vnos."
                    action={canWrite ? () => open('transaction', undefined, section === 'income') : undefined}
                  />
                )}
                <div className="pagination">
                  <span>{transactions.length} vnosov</span>
                  <div>
                    <button
                      className="icon-btn"
                      disabled={page <= 1}
                      aria-label="Prejšnja stran"
                      onClick={() => setPage(page - 1)}
                    >
                      <ChevronLeft size={18} />
                    </button>
                    <span>
                      {page} / {Math.max(1, Math.ceil(transactions.length / 15))}
                    </span>
                    <button
                      className="icon-btn"
                      disabled={page * 15 >= transactions.length}
                      aria-label="Naslednja stran"
                      onClick={() => setPage(page + 1)}
                    >
                      <ChevronRight size={18} />
                    </button>
                  </div>
                </div>
              </section>
            </>
          )}
          {section === 'recurring' && (
            <>
              <div className="info-strip">
                <Repeat2 size={19} />
                <span>
                  Predloge so opomnik in bližnjica za vnos. Znesek šteje šele ob potrditvi dejanskega plačila
                  ali prejema. Plača in položnice imajo lahko spremenljiv znesek, zavarovanje pa na primer le
                  deset obrokov.
                </span>
              </div>
              <div className="recurring-tabs">
                {[
                  ['active', 'Aktivne'],
                  ['paused', 'Ustavljene'],
                  ['finished', 'Zaključene'],
                  ['all', 'Vse'],
                ].map(([id, label]) => (
                  <button
                    key={id}
                    className={recurringFilter === id ? 'selected' : ''}
                    onClick={() => setRecurringFilter(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <section className="panel">
                {data.recurring.filter(
                  (r) =>
                    recurringFilter === 'all' ||
                    (recurringFilter === 'active' && r.active && !r.finished) ||
                    (recurringFilter === 'paused' && !r.active && !r.finished) ||
                    (recurringFilter === 'finished' && r.finished),
                ).length ? (
                  <div className="recurring-grid">
                    {data.recurring
                      .filter(
                        (r) =>
                          recurringFilter === 'all' ||
                          (recurringFilter === 'active' && r.active && !r.finished) ||
                          (recurringFilter === 'paused' && !r.active && !r.finished) ||
                          (recurringFilter === 'finished' && r.finished),
                      )
                      .map((r) => (
                        <article className="recurring-card" key={r.id}>
                          <div className="card-top">
                            <span className="stat-icon mint">
                              <Repeat2 size={21} />
                            </span>
                            <span
                              className={
                                'badge ' +
                                (r.finished
                                  ? 'paid'
                                  : !r.active
                                    ? 'neutral'
                                    : r.nextDue.slice(0, 10) < localToday()
                                      ? 'pending'
                                      : 'neutral')
                              }
                            >
                              {r.finished
                                ? 'Zaključeno'
                                : !r.active
                                  ? 'Ustavljeno'
                                  : r.frequency === 'MONTHLY'
                                    ? 'Mesečno'
                                    : r.frequency === 'YEARLY'
                                      ? 'Letno'
                                      : 'Enkratno'}
                            </span>
                          </div>
                          <h3>{r.title}</h3>
                          <p>
                            {cName(r.categoryId)} · {memberName(r.memberId)}
                          </p>
                          <strong className="recurring-amount">
                            {r.amountCents ? currency(r.amountCents) : 'Po dejanskem vnosu'}
                          </strong>
                          <small>
                            {r.amountMode === 'VARIABLE'
                              ? 'Spremenljiv znesek · prikazana je ocena ali zadnji vnos'
                              : 'Fiksni znesek'}
                          </small>
                          {!r.finished && (
                            <small
                              className={r.active && r.nextDue.slice(0, 10) < localToday() ? 'overdue' : ''}
                            >
                              Naslednji rok: {humanDate(r.nextDue)}
                            </small>
                          )}
                          <div className="recurring-detail">
                            <span>
                              {r.completedOccurrences}{' '}
                              {r.totalOccurrences ? `/ ${r.totalOccurrences} obrokov` : 'potrjenih vnosov'}
                            </span>
                            {r.endDate && <span>Do {humanDate(r.endDate)}</span>}
                          </div>
                          {canWrite && (
                            <>
                              <div className="card-bottom">
                                {r.active && !r.finished && (
                                  <button className="btn secondary" onClick={() => open('pay', r)}>
                                    <Check size={16} />
                                    {r.kind === 'INCOME' ? 'Zabeleži prejem' : 'Zabeleži plačilo'}
                                  </button>
                                )}
                                <button
                                  className="icon-btn"
                                  title="Uredi"
                                  aria-label={'Uredi ' + r.title}
                                  onClick={() => open('recurring', r)}
                                >
                                  <Pencil size={16} />
                                </button>
                                <button
                                  className="icon-btn danger"
                                  disabled={busy}
                                  title="Izbriši predlogo"
                                  aria-label={'Izbriši ' + r.title}
                                  onClick={() => remove('recurring', r.id, r.title)}
                                >
                                  <Trash2 size={16} />
                                </button>
                              </div>
                              <div className="recurring-extra">
                                {!r.finished && (
                                  <button
                                    className="text-action"
                                    disabled={busy}
                                    onClick={() => recurringState(r)}
                                  >
                                    {r.active ? 'Začasno ustavi' : 'Nadaljuj'}
                                  </button>
                                )}
                                {r.active && !r.finished && (
                                  <button className="text-action" disabled={busy} onClick={() => skip(r)}>
                                    Preskoči ta rok
                                  </button>
                                )}
                              </div>
                            </>
                          )}
                        </article>
                      ))}
                  </div>
                ) : (
                  <Empty
                    icon={Repeat2}
                    title="Roki po tvojem ritmu"
                    detail="Dodaj kredit, deset obrokov zavarovanja, spremenljivo položnico ali mesečno plačo."
                    action={canWrite ? () => open('recurring') : undefined}
                    label="Dodaj predlogo"
                  />
                )}
              </section>
            </>
          )}
          {section === 'documents' && (
            <>
              <div className="document-metrics">
                <span>
                  <FolderClosed size={18} />
                  <strong>{data.folders.length}</strong> map
                </span>
                <span>
                  <FileText size={18} />
                  <strong>{data.documents.length}</strong> dokumentov
                </span>
                <span>
                  <ShieldCheck size={18} />
                  Zaseben dostop
                </span>
              </div>
              <div className="documents-layout">
                <aside className="panel folder-panel">
                  <div className="panel-heading">
                    <h2>Moje mape</h2>
                    {canWrite && (
                      <button
                        className="icon-btn"
                        title="Nova mapa"
                        aria-label="Nova mapa"
                        onClick={() => open('folder')}
                      >
                        <FolderPlus size={19} />
                      </button>
                    )}
                  </div>
                  <button
                    className={'folder-item ' + (folder === 'all' ? 'selected' : '')}
                    onClick={() => setFolder('all')}
                  >
                    <FolderClosed size={17} />
                    <span>Vsi dokumenti</span>
                    <small>{data.documents.length}</small>
                  </button>
                  {[...data.folders]
                    .sort((a, b) =>
                      treeLabel(data.folders, a.id).localeCompare(treeLabel(data.folders, b.id), 'sl'),
                    )
                    .map((f) => (
                      <div
                        className={'folder-row ' + (over === f.id ? 'target13' : '')}
                        key={f.id}
                        onDragOver={(e) => {
                          if (dragging && canWrite) {
                            e.preventDefault();
                            setOver(f.id);
                          }
                        }}
                        onDragLeave={() => setOver('')}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (dragging) void moveDoc(dragging, f.id);
                        }}
                      >
                        <button
                          style={{
                            paddingLeft: 14 + (treeLabel(data.folders, f.id).split(' / ').length - 1) * 12,
                          }}
                          className={'folder-item ' + (folder === f.id ? 'selected' : '')}
                          onClick={() => setFolder(f.id)}
                          title={treeLabel(data.folders, f.id)}
                        >
                          <FolderClosed size={17} />
                          <span>{f.name}</span>
                          <small>{data.documents.filter((d) => d.folderId === f.id).length}</small>
                        </button>
                        {canWrite && (
                          <button
                            className="icon-btn folder-edit"
                            title={'Uredi ' + f.name}
                            aria-label={'Uredi mapo ' + f.name}
                            onClick={() => open('folder', f)}
                          >
                            <Pencil size={13} />
                          </button>
                        )}
                      </div>
                    ))}
                  <div className="folder-tip">
                    <CircleHelp size={17} />
                    <p>Ustvari svoje mape in podmape: na primer Hiša → Gradbeno dovoljenje.</p>
                  </div>
                </aside>
                <section className="panel documents-panel">
                  <div className="panel-heading">
                    <div>
                      <h2>{folder === 'all' ? 'Vsi dokumenti' : treeLabel(data.folders, folder)}</h2>
                      <p>PDF, JPG, PNG in WebP · do 20 MB na datoteko</p>
                    </div>
                    {folder !== 'all' && canWrite && (
                      <button
                        className="icon-btn danger"
                        disabled={busy}
                        title="Izbriši prazno mapo"
                        aria-label="Izbriši prazno mapo"
                        onClick={() =>
                          remove('folders', folder, treeLabel(data.folders, folder)).then(() =>
                            setFolder('all'),
                          )
                        }
                      >
                        <Trash2 size={17} />
                      </button>
                    )}
                  </div>
                  {canWrite && (
                    <label
                      className={'drop13 ' + (over === 'upload' ? 'target13' : '')}
                      onDragOver={(e) => {
                        if (!dragging) {
                          e.preventDefault();
                          setOver('upload');
                        }
                      }}
                      onDragLeave={() => setOver('')}
                      onDrop={(e) => {
                        e.preventDefault();
                        takeFiles(e.dataTransfer.files);
                      }}
                    >
                      <Upload size={23} />
                      <span>
                        Spusti datoteko ali klikni za izbiro
                        <small>Za premik povleci shranjen dokument na mapo ali izberi Uredi.</small>
                      </span>
                      <input
                        type="file"
                        aria-label="Izberi datoteko za nalaganje"
                        accept=".pdf,.jpeg,.jpg,.png,.webp"
                        onChange={(e) => {
                          if (e.target.files?.length) takeFiles(e.target.files);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  )}
                  <div className="filters">
                    <select
                      aria-label="Veljavnost dokumentov"
                      value={expiry}
                      onChange={(e) => setExpiry(e.target.value)}
                    >
                      <option value="all">Vsi roki</option>
                      <option value="soon">Poteče v 30 dneh</option>
                      <option value="past">Že poteklo</option>
                    </select>
                    <div className="search-field">
                      <Search size={17} />
                      <input
                        aria-label="Išči dokumente"
                        placeholder="Poišči dokument ali opombo …"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                      />
                    </div>
                  </div>
                  {documents.length ? (
                    <div className="doc-grid">
                      {documents.map((d) => (
                        <article
                          draggable={canWrite && !busy}
                          onDragStart={(e) => {
                            setDragging(d.id);
                            e.dataTransfer.effectAllowed = 'move';
                            e.dataTransfer.setData('application/x-domora-id', d.id);
                          }}
                          onDragEnd={() => {
                            setOver('');
                            setDragging('');
                          }}
                          className={'doc-card ' + (dragging === d.id ? 'drag13' : '')}
                          key={d.id}
                        >
                          <div className="doc-preview">
                            {d.mime === 'application/pdf' ? (
                              <FileText size={39} strokeWidth={1.3} />
                            ) : (
                              <FileImage size={39} strokeWidth={1.3} />
                            )}
                            <span>
                              {d.mime === 'application/pdf' ? 'PDF' : d.mime.split('/')[1].toUpperCase()}
                            </span>
                            <a
                              href={'/api/documents/' + d.id}
                              className="download-bubble"
                              title="Prenesi dokument"
                              aria-label={'Prenesi ' + d.title}
                            >
                              <Download size={18} />
                            </a>
                          </div>
                          <div className="doc-info">
                            <h3 title={d.title}>{d.title}</h3>
                            <p>{treeLabel(data.folders, d.folderId)}</p>
                            <small>
                              {d.size < 1024 * 1024
                                ? `${Math.ceil(d.size / 1024)} KB`
                                : `${(d.size / 1024 / 1024).toFixed(1)} MB`}{' '}
                              · {humanDate(d.createdAt)}
                            </small>
                            {d.notes && <p className="doc-note">{d.notes}</p>}
                            {d.transactionId && <span className="badge neutral">Povezan z vnosom</span>}
                            {d.expiresAt && (
                              <small
                                className={
                                  d.expiresAt.slice(0, 10) < localToday() ? 'overdue' : 'expiry-label'
                                }
                              >
                                Velja do {humanDate(d.expiresAt)}
                              </small>
                            )}
                            {canWrite && (
                              <div className="doc-actions">
                                <button className="text-action" onClick={() => open('document', d)}>
                                  <Pencil size={14} /> Uredi
                                </button>
                                <button
                                  className="icon-btn danger"
                                  disabled={busy}
                                  title="Izbriši dokument"
                                  aria-label={'Izbriši ' + d.title}
                                  onClick={() => remove('documents', d.id, d.title)}
                                >
                                  <Trash2 size={15} />
                                </button>
                              </div>
                            )}
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <Empty
                      icon={FolderClosed}
                      title="Prostor za pomembne papirje"
                      detail="Shrani gradbeno dovoljenje, garancijo za napravo ali račun. Naslednjič bo vse pri roki."
                      action={canWrite ? () => open('document') : undefined}
                      label="Dodaj dokument"
                    />
                  )}
                </section>
              </div>
            </>
          )}
          {section === 'categories' && (
            <>
              <div className="info-strip">
                <SlidersHorizontal size={19} />
                <span>
                  Postavke so prilagodljive. Dodaj npr. <strong>Avto → Gorivo, Leasing, Zavarovanje</strong>.
                  Mesečni limit nastavi za celo postavko ali posamezno podpostavko.
                </span>
              </div>
              <div className="category-grid">
                {['EXPENSE', 'INCOME'].map((kind) => (
                  <section className="panel" key={kind}>
                    <div className="panel-heading">
                      <h2>{kind === 'EXPENSE' ? 'Postavke stroškov' : 'Viri prihodkov'}</h2>
                      <span className="badge neutral">
                        {data.categories.filter((c) => c.kind === kind).length}
                      </span>
                    </div>
                    <div className="category-list">
                      {data.categories
                        .filter((c) => c.kind === kind)
                        .sort((a, b) => cName(a.id).localeCompare(cName(b.id), 'sl'))
                        .map((c) => (
                          <div className="category-item" key={c.id}>
                            <span className="color-swatch" style={{ background: c.color }} />
                            <div>
                              <strong>{cName(c.id)}</strong>
                              <small>
                                {c.budgetCents > 0
                                  ? `Mesečni limit: ${currency(c.budgetCents)}`
                                  : 'Brez mesečnega limita'}
                              </small>
                            </div>
                            {canWrite && (
                              <>
                                <button
                                  className="icon-btn"
                                  title="Uredi"
                                  aria-label={'Uredi ' + c.name}
                                  onClick={() => open('category', c)}
                                >
                                  <Pencil size={15} />
                                </button>
                                <button
                                  className="icon-btn danger"
                                  disabled={busy}
                                  title="Izbriši"
                                  aria-label={'Izbriši ' + c.name}
                                  onClick={() => remove('categories', c.id, c.name)}
                                >
                                  <Trash2 size={15} />
                                </button>
                              </>
                            )}
                          </div>
                        ))}
                    </div>
                  </section>
                ))}
              </div>
            </>
          )}
          {section === 'statistics' && (
            <>
              <FamilyInsights
                members={data.members}
                entries={view.monthly}
                sourceName={cName}
                period={dateLabel}
                onAddMember={canWrite ? () => open('member') : undefined}
              />
              <div className="summary-grid three">
                <div className="stat-card">
                  <span className="stat-label">Prejeti prihodki</span>
                  <strong>{currency(view.income)}</strong>
                </div>
                <div className="stat-card">
                  <span className="stat-label">Plačani stroški</span>
                  <strong>{currency(view.expense)}</strong>
                </div>
                <div className="stat-card featured">
                  <span className="stat-label">Delež preostanka</span>
                  <strong>
                    {view.income > 0
                      ? `${Math.round(((view.income - view.expense) / view.income) * 100)} %`
                      : '—'}
                  </strong>
                  <small>Glede na prejeti prihodek</small>
                </div>
              </div>
              <div className="category-grid">
                <section className="panel">
                  <div className="panel-heading">
                    <h2>Poraba po postavkah</h2>
                    <span className="muted">{dateLabel}</span>
                  </div>
                  {view.breakdown.filter((c) => c.spent > 0).length ? (
                    <div className="breakdown">
                      {view.breakdown
                        .filter((c) => c.spent > 0)
                        .map((c) => (
                          <div className="breakdown-row" key={c.id}>
                            <div>
                              <span>
                                <i style={{ background: c.color }} />
                                {c.name}
                              </span>
                              <strong>
                                {currency(c.spent)}{' '}
                                <small>({Math.round((c.spent / Math.max(1, view.expense)) * 100)} %)</small>
                              </strong>
                            </div>
                            <div className="track">
                              <span
                                style={{
                                  width: `${(c.spent / Math.max(1, view.expense)) * 100}%`,
                                  background: c.color,
                                }}
                              />
                            </div>
                          </div>
                        ))}
                    </div>
                  ) : (
                    <Empty
                      title="Še ni porabe"
                      detail="Statistika se napolni s plačanimi stroški izbranega meseca."
                    />
                  )}
                </section>
                <section className="panel">
                  <div className="panel-heading">
                    <h2>Mesečni limiti</h2>
                    <button className="text-action" onClick={() => go('categories')}>
                      Uredi <ArrowRight size={14} />
                    </button>
                  </div>
                  {data.categories.some((c) => c.budgetCents > 0) ? (
                    <div className="breakdown">
                      {data.categories
                        .filter((c) => c.budgetCents > 0)
                        .map((c) => {
                          const ids = folderDescendants(data.categories, c.id);
                          const spent = view.paid
                            .filter((t) => t.kind === 'EXPENSE' && ids.has(t.categoryId))
                            .reduce((s, t) => s + t.amountCents, 0);
                          return (
                            <div className="breakdown-row" key={c.id}>
                              <div>
                                <span>{cName(c.id)}</span>
                                <strong className={spent > c.budgetCents ? 'overdue' : ''}>
                                  {currency(spent)} / {currency(c.budgetCents)}
                                </strong>
                              </div>
                              <div className="track">
                                <span
                                  style={{
                                    width: `${Math.min(100, (spent / c.budgetCents) * 100)}%`,
                                    background: spent > c.budgetCents ? '#b95b4b' : c.color,
                                  }}
                                />
                              </div>
                              <small>
                                {spent > c.budgetCents
                                  ? 'Presežen limit za ' + currency(spent - c.budgetCents)
                                  : 'Na voljo še ' + currency(c.budgetCents - spent)}
                              </small>
                            </div>
                          );
                        })}
                    </div>
                  ) : (
                    <Empty
                      title="Določi svoj okvir"
                      detail="Pri postavki nastavi mesečni limit in spremljaj, koliko je še na voljo."
                      action={canWrite ? () => go('categories') : undefined}
                      label="Uredi limite"
                    />
                  )}
                </section>
              </div>
              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h2>Šest mesecev v številkah</h2>
                    <p>Dejanski prihodki in plačani stroški</p>
                  </div>
                  <a href="/api/export" className="btn subtle">
                    <Download size={16} />
                    Izvozi vse vnose
                  </a>
                </div>
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Mesec</th>
                        <th className="right">Prihodki</th>
                        <th className="right">Odhodki</th>
                        <th className="right">Preostanek</th>
                      </tr>
                    </thead>
                    <tbody>
                      {view.series.map((s) => (
                        <tr key={s.month}>
                          <td>{s.month}</td>
                          <td className="right positive money">{currency(s.income)}</td>
                          <td className="right money">{currency(s.expense)}</td>
                          <td className="right money">{currency(s.income - s.expense)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
          {section === 'settings' && (
            <div className="settings-grid">
              <section className="panel">
                <div className="panel-heading">
                  <h2>Moj profil</h2>
                  <Users size={20} />
                </div>
                <div className="settings-body">
                  <div className="profile-row">
                    <span className="avatar large">{data.user.name[0].toUpperCase()}</span>
                    <div>
                      <h3>{data.user.name}</h3>
                      <p>{data.user.email}</p>
                      <span className="badge paid">Skupni račun</span>
                    </div>
                  </div>
                  <div className="settings-buttons">
                    <button className="btn secondary" onClick={() => open('profile')}>
                      Uredi ime
                    </button>
                    <button className="btn secondary" onClick={() => open('password')}>
                      Spremeni geslo
                    </button>
                    <button
                      className="btn secondary"
                      onClick={async () => {
                        await authClient.signOut();
                        location.replace('/login');
                      }}
                    >
                      <LogOut size={16} />
                      Odjava
                    </button>
                  </div>
                  <div className="security-note">
                    <ShieldCheck size={22} />
                    <div>
                      <strong>Dodatna zaščita je vključena</strong>
                      <p>Ob prijavi je obvezna koda po e-pošti. E-poštni naslov je prijavna identiteta.</p>
                    </div>
                  </div>
                  <button
                    className="text-action"
                    onClick={async () => {
                      const r = await authClient.listSessions();
                      if (r.error) setToast('Sej ni mogoče naložiti.');
                      else
                        setSessions(
                          r.data.map((s) => ({
                            token: s.token,
                            userAgent: s.userAgent || undefined,
                            createdAt: new Date(s.createdAt).toISOString(),
                            expiresAt: new Date(s.expiresAt).toISOString(),
                          })),
                        );
                    }}
                  >
                    Pokaži aktivne seje <ArrowRight size={15} />
                  </button>
                  {sessions.length > 0 && (
                    <div className="sessions">
                      {sessions.map((s, i) => (
                        <div key={i}>
                          <strong>{s.userAgent?.slice(0, 90) || 'Naprava'}</strong>
                          <small>Veljavna do {humanDate(s.expiresAt)}</small>
                        </div>
                      ))}
                      <button
                        className="btn secondary"
                        onClick={async () => {
                          const r = await authClient.revokeOtherSessions();
                          if (r.error) setToast('Odjava ni uspela.');
                          else {
                            setToast('Druge naprave so odjavljene.');
                            setSessions([]);
                          }
                        }}
                      >
                        Odjavi druge naprave
                      </button>
                    </div>
                  )}
                </div>
              </section>
              <section className="panel">
                <div className="panel-heading">
                  <h2>Družinski člani</h2>
                  {owner && (
                    <button className="text-action" onClick={() => open('household')}>
                      Ime doma
                    </button>
                  )}
                </div>
                <div className="settings-body">
                  <h3>{data.household.name}</h3>
                  <p className="muted">
                    En skupni račun, več članov po imenu. Član ne potrebuje e-pošte ali gesla. Pri vsakem
                    vnosu izbereš, kdo je strošek plačal oziroma prihodek prejel.
                  </p>
                  {data.members.map((m) => (
                    <div className={'member-row ' + (m.archived ? 'archived-member' : '')} key={m.id}>
                      <span className="avatar small" style={{ background: m.color + '18', color: m.color }}>
                        {m.name[0].toUpperCase()}
                      </span>
                      <div>
                        <strong>{m.name}</strong>
                        <small>
                          {m.archived ? 'Arhiviran · zgodovina ohranjena' : 'Aktiven družinski član'}
                        </small>
                      </div>
                      {canWrite && (
                        <>
                          <button
                            className="icon-btn"
                            aria-label={'Uredi člana ' + m.name}
                            onClick={() => open('member', m)}
                          >
                            <Pencil size={15} />
                          </button>
                          <button className="text-action" disabled={busy} onClick={() => memberState(m)}>
                            {m.archived ? 'Obnovi' : 'Arhiviraj'}
                          </button>
                        </>
                      )}
                    </div>
                  ))}
                  {canWrite && (
                    <button className="btn secondary" onClick={() => open('member')}>
                      <Plus size={16} />
                      Dodaj člana
                    </button>
                  )}
                </div>
              </section>
              <section className="panel">
                <div className="panel-heading">
                  <h2>Podatki in kopije</h2>
                  <FolderClosed size={20} />
                </div>
                <div className="settings-body">
                  <p className="muted">
                    Izvozi finančne vnose za Excel. Celotna varnostna kopija vključuje tudi uporabnike, mape
                    in datoteke.
                  </p>
                  <a href="/api/export" className="btn secondary">
                    <Download size={16} />
                    Izvozi transakcije CSV
                  </a>
                  <div className="security-note">
                    <CircleHelp size={21} />
                    <div>
                      <strong>Varnostne kopije</strong>
                      <p>
                        {data.environment === 'development'
                          ? 'Razvoj je ločen od produkcije. Dnevne varnostne kopije so tukaj izključene.'
                          : 'Kopija nastane ob zagonu storitve in vsak dan ob 03.00, ko Docker deluje. Hrani se zadnjih 15 dnevnih kopij.'}
                      </p>
                    </div>
                  </div>
                </div>
              </section>
              <section className="panel">
                <div className="panel-heading">
                  <h2>Zadnja dejavnost</h2>
                  <ShieldCheck size={19} />
                </div>
                <div className="activity-list">
                  {data.audits.length ? (
                    data.audits.slice(0, 10).map((a) => (
                      <div key={a.id}>
                        <span className="activity-dot" />
                        <div>
                          <strong>{a.action}</strong>
                          <p>{a.target}</p>
                          <small>
                            {a.actorId === data.user.id ? data.user.name : 'Skupni račun'} ·{' '}
                            {new Date(a.createdAt).toLocaleString('sl-SI')}
                          </small>
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="muted">Tukaj bodo zabeležene pomembne spremembe.</p>
                  )}
                </div>
              </section>
            </div>
          )}
          <footer className="page-footer">
            <span>domora.</span>
            <small>Vse pomembno. Na svojem mestu.</small>
          </footer>
        </main>
      </div>
      {palette && (
        <ModalBox title="Hitro iskanje" close={() => setPalette(false)}>
          <div className="finder13">
            <input
              autoFocus
              aria-label="Išči po Domori"
              placeholder="Vnos, član, dokument ali stran …"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') results[0]?.action();
              }}
            />
            <small>Vsi meseci · Enter odpre prvi zadetek</small>
            {results.length ? (
              results.map((r) => (
                <button key={r.id} onClick={r.action}>
                  <span>
                    <b>{r.title}</b>
                    <small>{r.detail}</small>
                  </span>
                  <ArrowRight size={17} />
                </button>
              ))
            ) : (
              <p>Ni zadetkov. Poskusi s krajšim izrazom.</p>
            )}
          </div>
        </ModalBox>
      )}
      {toast && (
        <div className="toast" role="status">
          <Check size={17} />
          {toast}
          <button className="icon-btn" aria-label="Zapri obvestilo" onClick={() => setToast('')}>
            <X size={15} />
          </button>
        </div>
      )}
      {modal && (
        <ModalBox
          title={modalTitle}
          close={() => {
            if (!busy) setModal(null);
          }}
        >
          <form onSubmit={save} className="modal-form">
            <div className="form-grid">
              {(modal.kind === 'transaction' || modal.kind === 'recurring' || modal.kind === 'category') && (
                <div className="wide">
                  <span className="field-label">Vrsta</span>
                  <div className="segmented">
                    <button
                      type="button"
                      className={formKind === 'EXPENSE' ? 'selected' : ''}
                      onClick={() => setFormKind('EXPENSE')}
                    >
                      Odhodek
                    </button>
                    <button
                      type="button"
                      className={formKind === 'INCOME' ? 'selected' : ''}
                      onClick={() => setFormKind('INCOME')}
                    >
                      Prihodek
                    </button>
                  </div>
                </div>
              )}
              {['transaction', 'recurring'].includes(modal.kind) && (
                <>
                  <Field label="Naziv" wide>
                    <input
                      name="title"
                      required
                      maxLength={120}
                      defaultValue={modal.item?.title}
                      placeholder={formKind === 'EXPENSE' ? 'Npr. elektrika – november' : 'Npr. plača'}
                    />
                  </Field>
                  <Field label="Znesek (€)">
                    <input
                      name="amount"
                      required={modal.kind !== 'recurring' || amountMode === 'FIXED'}
                      inputMode="decimal"
                      pattern="[0-9]+([.,][0-9]{1,2})?"
                      defaultValue={amountValue(modal.item?.amountCents)}
                      placeholder="0,00"
                    />
                  </Field>
                  <Field label={formKind === 'INCOME' ? 'Vir prihodka' : 'Postavka'}>
                    <select
                      key={formKind}
                      name="categoryId"
                      required
                      defaultValue={modal.item?.kind === formKind ? modal.item?.categoryId : ''}
                    >
                      <option value="" disabled>
                        Izberi postavko
                      </option>
                      {data.categories
                        .filter((c) => c.kind === formKind)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {cName(c.id)}
                          </option>
                        ))}
                    </select>
                  </Field>
                </>
              )}
              {modal.kind === 'transaction' && (
                <>
                  <Field label="Datum">
                    <input
                      type="date"
                      name="date"
                      required
                      defaultValue={
                        modal.item?.date?.slice(0, 10) ||
                        (month === localToday().slice(0, 7) ? localToday() : month + '-01')
                      }
                    />
                  </Field>
                  <Field label="Status">
                    <select name="status" defaultValue={modal.item?.status || 'PAID'}>
                      <option value="PAID">Plačano / prejeto</option>
                      <option value="PENDING">Predvideno / še neplačano</option>
                    </select>
                  </Field>
                </>
              )}
              {modal.kind === 'recurring' && (
                <>
                  <Field label="Znesek predloge">
                    <select value={amountMode} onChange={(e) => setAmountMode(e.target.value)}>
                      <option value="FIXED">Fiksni znesek</option>
                      <option value="VARIABLE">Spremenljiv znesek / ocena</option>
                    </select>
                  </Field>
                  <Field label="Ponavljanje">
                    <select value={frequency} onChange={(e) => setFrequency(e.target.value)}>
                      <option value="MONTHLY">Vsak mesec</option>
                      <option value="YEARLY">Vsako leto</option>
                      <option value="ONCE">Enkratno</option>
                    </select>
                  </Field>
                  <Field label="Naslednji rok">
                    <input
                      name="nextDue"
                      type="date"
                      required
                      defaultValue={modal.item?.nextDue?.slice(0, 10) || localToday()}
                    />
                  </Field>
                  <Field label="Število obrokov skupaj">
                    <input
                      name="totalOccurrences"
                      type="number"
                      min={1}
                      max={600}
                      disabled={frequency === 'ONCE'}
                      defaultValue={modal.item?.totalOccurrences ?? ''}
                      placeholder="Prazno = brez omejitve"
                    />
                  </Field>
                  <Field label="Končni datum (neobvezno)" wide>
                    <input
                      name="endDate"
                      type="date"
                      defaultValue={modal.item?.endDate?.slice(0, 10) || ''}
                    />
                  </Field>
                  <p className="form-help wide">
                    Pri spremenljivem znesku lahko oceno pustiš prazno. Ob potrditvi vedno vneseš dejanski
                    znesek. Za zavarovanje z desetimi mesečnimi obroki vpiši 10; po zadnjem se predloga
                    zaključi.
                  </p>
                </>
              )}
              {['transaction', 'recurring'].includes(modal.kind) && (
                <Field label={formKind === 'INCOME' ? 'Prejemnik prihodka' : 'Kdo je plačal?'} wide>
                  <select
                    name="memberId"
                    required
                    defaultValue={
                      modal.item?.memberId ||
                      memberFilter ||
                      (activeMembers.length === 1 ? activeMembers[0].id : '')
                    }
                  >
                    <option value="" disabled>
                      Izberi družinskega člana
                    </option>
                    {memberOptions(modal.item?.memberId)}
                  </select>
                </Field>
              )}
              {modal.kind === 'transaction' && (
                <Field label="Opomba" wide>
                  <textarea
                    name="notes"
                    maxLength={3000}
                    defaultValue={modal.item?.notes}
                    placeholder="Po želji dodaj podrobnosti …"
                  />
                </Field>
              )}
              {modal.kind === 'category' && (
                <>
                  <Field label="Ime postavke" wide>
                    <input
                      name="name"
                      required
                      maxLength={120}
                      defaultValue={modal.item?.name}
                      placeholder="Npr. Avto, Gorivo, Rekreacija …"
                    />
                  </Field>
                  <Field label="Nadrejena postavka" wide>
                    <select name="parentId" key={formKind} defaultValue={modal.item?.parentId || ''}>
                      <option value="">Samostojna postavka</option>
                      {data.categories
                        .filter(
                          (c) =>
                            c.kind === formKind &&
                            c.id !== modal.item?.id &&
                            (!modal.item?.id || !folderDescendants(data.categories, modal.item.id).has(c.id)),
                        )
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {cName(c.id)}
                          </option>
                        ))}
                    </select>
                  </Field>
                  <Field label="Mesečni limit (€)">
                    <input
                      name="budget"
                      inputMode="decimal"
                      defaultValue={amountValue(modal.item?.budgetCents) || '0'}
                      placeholder="0 = brez limita"
                    />
                  </Field>
                  <Field label="Barva">
                    <input name="color" type="color" defaultValue={modal.item?.color || '#3d7c6b'} />
                  </Field>
                </>
              )}
              {modal.kind === 'folder' && (
                <>
                  <Field label="Ime mape" wide>
                    <input
                      name="name"
                      required
                      maxLength={120}
                      defaultValue={modal.item?.name}
                      placeholder="Npr. Gradbeno dovoljenje"
                    />
                  </Field>
                  <Field label="Nadrejena mapa" wide>
                    <select
                      name="parentId"
                      defaultValue={modal.item?.parentId || (folder === 'all' ? '' : folder)}
                    >
                      <option value="">Glavna mapa</option>
                      {data.folders
                        .filter(
                          (f) =>
                            f.id !== modal.item?.id &&
                            (!modal.item?.id || !folderDescendants(data.folders, modal.item.id).has(f.id)),
                        )
                        .map((f) => (
                          <option key={f.id} value={f.id}>
                            {treeLabel(data.folders, f.id)}
                          </option>
                        ))}
                    </select>
                  </Field>
                </>
              )}
              {modal.kind === 'document' && (
                <>
                  <Field label="Naziv dokumenta" wide>
                    <input
                      name="title"
                      required
                      maxLength={120}
                      defaultValue={modal.item?.title}
                      placeholder="Npr. Gradbeno dovoljenje – hiša"
                    />
                  </Field>
                  <Field label="Mapa" wide>
                    <select
                      name="folderId"
                      required
                      defaultValue={modal.item?.folderId || (folder === 'all' ? '' : folder)}
                    >
                      <option value="" disabled>
                        Izberi mapo
                      </option>
                      {data.folders.map((f) => (
                        <option key={f.id} value={f.id}>
                          {treeLabel(data.folders, f.id)}
                        </option>
                      ))}
                    </select>
                  </Field>
                  {!modal.item?.id && (
                    <Field label="Datoteka" wide>
                      <div className="upload-zone">
                        <Upload size={25} />
                        <span>{dropped?.name || 'Izberi dokument ali sliko'}</span>
                        <input
                          name="file"
                          onChange={() => setDropped(null)}
                          type="file"
                          accept="application/pdf,image/png,image/jpeg,image/webp"
                          required={!dropped}
                        />
                        <small>PDF, JPG, PNG, WebP · največ 20 MB</small>
                      </div>
                    </Field>
                  )}
                  <Field label="Velja do (neobvezno)">
                    <input
                      name="expiresAt"
                      type="date"
                      defaultValue={modal.item?.expiresAt?.slice(0, 10) || ''}
                    />
                  </Field>
                  <Field label="Povezan finančni vnos">
                    <select name="transactionId" defaultValue={modal.item?.transactionId || ''}>
                      <option value="">Brez povezave</option>
                      {data.transactions.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title} · {currency(t.amountCents)} · {humanDate(t.date)}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Opomba" wide>
                    <textarea
                      name="notes"
                      maxLength={3000}
                      defaultValue={modal.item?.notes}
                      placeholder="Npr. številka garancije, model naprave …"
                    />
                  </Field>
                </>
              )}
              {modal.kind === 'pay' && (
                <>
                  <div className="form-help wide">
                    <strong>{modal.item?.title}</strong>
                    <p>Član: {memberName(modal.item?.memberId || '')}</p>
                    <p>
                      Potrdi dejanski znesek in datum. Dodan bo en plačan vnos, rok obveznosti pa se bo
                      premaknil na naslednje obdobje.
                    </p>
                  </div>
                  <Field label="Dejanski znesek (€)">
                    <input
                      name="amount"
                      required
                      inputMode="decimal"
                      defaultValue={
                        modal.item?.amountMode === 'VARIABLE' ? '' : amountValue(modal.item?.amountCents)
                      }
                      placeholder="Vnesi dejanski znesek"
                    />
                  </Field>
                  <Field label="Datum plačila / prejema">
                    <input name="date" type="date" required defaultValue={localToday()} />
                  </Field>
                </>
              )}
              {modal.kind === 'member' && (
                <>
                  <Field label="Ime ali naziv člana" wide>
                    <input
                      name="name"
                      required
                      maxLength={80}
                      defaultValue={modal.item?.name}
                      placeholder="Npr. Blaž ali Partnerka"
                    />
                  </Field>
                  <Field label="Barva v pregledih" wide>
                    <input name="color" type="color" defaultValue={modal.item?.color || '#638db4'} />
                  </Field>
                  <p className="form-help wide">
                    To je član gospodinjstva za razčlenitev financ. Uporabljata isti prijavni račun. E-pošta
                    in ločeno geslo nista potrebna.
                  </p>
                </>
              )}
              {modal.kind === 'profile' && (
                <Field label="Tvoje ime" wide>
                  <input name="name" required maxLength={120} defaultValue={data.user.name} />
                </Field>
              )}
              {modal.kind === 'household' && (
                <Field label="Ime gospodinjstva" wide>
                  <input name="name" required maxLength={120} defaultValue={data.household.name} />
                </Field>
              )}
              {modal.kind === 'password' && (
                <>
                  <Field label="Trenutno geslo" wide>
                    <input name="currentPassword" type="password" required autoComplete="current-password" />
                  </Field>
                  <Field label="Novo geslo" wide>
                    <input
                      name="newPassword"
                      type="password"
                      required
                      minLength={12}
                      maxLength={128}
                      autoComplete="new-password"
                    />
                  </Field>
                  <Field label="Ponovi novo geslo" wide>
                    <input
                      name="confirm"
                      type="password"
                      required
                      minLength={12}
                      maxLength={128}
                      autoComplete="new-password"
                    />
                  </Field>
                  <p className="form-help wide">Druge naprave bodo po spremembi odjavljene.</p>
                </>
              )}
            </div>
            {formError && (
              <div className="alert error" role="alert">
                {formError}
              </div>
            )}
            <div className="modal-footer">
              <button type="button" className="btn secondary" disabled={busy} onClick={() => setModal(null)}>
                Prekliči
              </button>
              <button className="btn primary" disabled={busy}>
                {busy ? (
                  <>
                    <LoaderCircle size={16} className="spin" />
                    Shranjujem …
                  </>
                ) : (
                  <>
                    <Check size={17} />
                    {modal.kind === 'pay' ? 'Potrdi vnos' : 'Shrani'}
                  </>
                )}
              </button>
            </div>
          </form>
        </ModalBox>
      )}
    </div>
  );
}
