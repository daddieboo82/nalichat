// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Home from '@/pages/Home';
import WorldHub from '@/pages/WorldHub';
import DesktopNav from '@/components/navigation/DesktopNav';
import MobileNav from '@/components/navigation/MobileNav';
import MobileHeader from '@/components/navigation/MobileHeader';
import WelcomeTour from '@/components/onboarding/WelcomeTour';
import NotificationBell from '@/components/notifications/NotificationBell';

const mockBase44 = vi.hoisted(() => ({
  auth: {
    me: vi.fn(),
    updateMe: vi.fn(),
  },
  functions: {
    invoke: vi.fn(),
  },
  entities: {
    Conversation: { list: vi.fn() },
    Notification: {
      filter: vi.fn(),
      subscribe: vi.fn(() => () => {}),
      update: vi.fn(),
    },
  },
}));

const mockAuthState = vi.hoisted(() => ({
  current: {
    user: null,
    isAuthenticated: false,
    logout: vi.fn(),
  },
}));

const mockCartState = vi.hoisted(() => ({
  current: {
    items: [],
    setIsOpen: vi.fn(),
  },
}));

const mockToast = vi.hoisted(() => vi.fn());
const mockPush = vi.hoisted(() => ({
  registerServiceWorker: vi.fn(() => Promise.resolve()),
  requestPushPermission: vi.fn(),
  showPushNotification: vi.fn(),
  getPermissionStatus: vi.fn(() => 'default'),
}));

vi.mock('@/api/base44Client', () => ({ base44: mockBase44 }));
vi.mock('@/lib/AuthContext', () => ({ useAuth: () => mockAuthState.current }));
vi.mock('@/lib/LockedChatsContext', () => ({
  useLockedChats: () => ({
    isReady: true,
    isUnlocked: true,
    lockedConversationIds: [],
    canAccessConversation: () => true,
  }),
}));
vi.mock('@/lib/CartContext', () => ({ useCart: () => mockCartState.current }));
vi.mock('@/hooks/use-sound', () => ({
  sounds: { click: vi.fn(), nav: vi.fn(), like: vi.fn(), notification: vi.fn() },
}));
vi.mock('framer-motion', () => ({
  motion: new Proxy({}, {
    get: () => ({ children, layoutId, initial, animate, exit, transition, variants, whileHover, whileTap, custom, ...props }) => (
      <div {...props}>{children}</div>
    ),
  }),
  AnimatePresence: ({ children }) => <>{children}</>,
  useReducedMotion: () => false,
}));
vi.mock('@/components/layout/PullToRefresh', () => ({
  default: ({ children }) => <div>{children}</div>,
}));
vi.mock('@/components/home/QuickStartGuide', () => ({ default: () => <div>Quick Start Guide</div> }));
vi.mock('@/components/home/StudioTutorial', () => ({ default: () => <div>Studio Tutorial</div> }));
vi.mock('@/components/home/HowItWorks', () => ({ default: () => <div>How It Works</div> }));
vi.mock('@/components/home/DonationButton', () => ({ default: () => <button>Donate</button> }));
vi.mock('@/components/onboarding/ImmersiveOnboarding', () => ({
  default: ({ onDismiss }) => <button onClick={onDismiss}>Immersive Onboarding</button>,
  VISITOR_ONBOARDING_STORAGE_KEY: 'nali_onboarding_seen',
}));
vi.mock('@/components/navigation/RecentlyVisited', () => ({ useRecentPages: () => [], default: () => <div>Recently Visited</div> }));
vi.mock('@/components/branding/Logo', () => ({ default: () => <div>Logo</div> }));
vi.mock('@/components/ui/sheet', () => ({
  Sheet: ({ open, onOpenChange, children }) => <div data-open={open}>{children}</div>,
  SheetContent: ({ children }) => <div role="dialog">{children}</div>,
  SheetHeader: ({ children }) => <div>{children}</div>,
  SheetTitle: ({ children }) => <div>{children}</div>,
  SheetDescription: ({ children }) => <div>{children}</div>,
}));
vi.mock('@/components/ui/dropdown-menu', () => ({
  DropdownMenu: ({ children }) => <div>{children}</div>,
  DropdownMenuTrigger: ({ children }) => <div>{children}</div>,
  DropdownMenuContent: ({ children }) => <div>{children}</div>,
  DropdownMenuItem: ({ children, onClick, asChild, ...props }) => {
    if (asChild) return React.cloneElement(children, props);
    return <button onClick={onClick}>{children}</button>;
  },
}));
vi.mock('@/components/ui/use-toast', () => ({ useToast: () => ({ toast: mockToast }) }));
vi.mock('@/lib/pushNotifications', () => mockPush);

const renderWithProviders = (ui, initialEntries = ['/']) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
};

function MobileNavHarness() {
  const navigate = useNavigate();
  const location = useLocation();

  return (
    <>
      <MobileNav />
      <div data-testid="location">{location.pathname + location.search}</div>
      <Routes>
        <Route path="/" element={<div>Home page</div>} />
        <Route path="/explore" element={<div>Explore page</div>} />
        <Route path="/messages" element={<div>Messages page</div>} />
        <Route path="/profile" element={<button onClick={() => navigate('/profile?id=42')}>Go profile detail</button>} />
        <Route path="/world/:worldId" element={<div>World mall</div>} />
      </Routes>
    </>
  );
}

describe('home, navigation, and recovery flows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    mockAuthState.current = { user: null, isAuthenticated: false, authChecked: true, logout: vi.fn() };
    mockCartState.current = { items: [], setIsOpen: vi.fn() };
    mockBase44.auth.me.mockResolvedValue(null);
    mockBase44.auth.updateMe.mockResolvedValue(undefined);
    mockBase44.functions.invoke.mockResolvedValue({ data: { success: true } });
    mockBase44.entities.Conversation.list.mockResolvedValue([]);
    mockBase44.entities.Notification.filter.mockResolvedValue([]);
  });

  afterEach(() => {
    cleanup();
  });

  it('shows the anonymous home conversion flow immediately on first visit', async () => {
    renderWithProviders(<Home />);

    expect(screen.queryByRole('button', { name: 'Immersive Onboarding' })).toBeNull();
    expect(screen.getAllByRole('link', { name: /Get started|Create your free account/i })).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Log in' }).getAttribute('href')).toBe('/login');
    expect(screen.queryByRole('navigation', { name: 'Creator quick actions' })).toBeNull();
    expect(screen.getByRole('heading', { name: /Record your next track.*Create together/i })).toBeTruthy();
  });

  it('renders the lightweight landing while session discovery is pending', () => {
    mockAuthState.current = { ...mockAuthState.current, authChecked: false };
    renderWithProviders(<Home />);
    expect(screen.getByRole('heading', { name: /Record your next track.*Create together/i })).toBeTruthy();
    expect(screen.queryByRole('navigation', { name: 'Creator quick actions' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Log in' })).toBeTruthy();
  });

  it('offers direct first actions after the current user completes setup', () => {
    mockAuthState.current = {
      ...mockAuthState.current,
      user: { id: 'new-creator', onboarding_completed: true },
      isAuthenticated: true,
    };
    renderWithProviders(<Home />, [{ pathname: '/', state: { setupCompletedBy: 'new-creator' } }]);

    expect(screen.getByRole('link', { name: 'Record in Studio' }).getAttribute('href')).toBe('/studio');
    expect(screen.getByRole('link', { name: 'Send a message' }).getAttribute('href')).toBe('/messages');
    fireEvent.click(screen.getByRole('button', { name: 'Explore NaliBase' }));
    expect(screen.queryByRole('heading', { name: 'Your profile is ready' })).toBeNull();
  });

  it('renders the logged-in NaliBase world hub after onboarding', async () => {
    mockAuthState.current = {
      user: {
        id: 'user-1',
        display_name: 'Fresh',
        full_name: 'Fresh User',
        onboarding_completed: true,
        welcome_tour_completed: true,
      },
      isAuthenticated: true,
      authChecked: true,
      logout: vi.fn(),
    };

    renderWithProviders(<Home />);

    expect(screen.getByText('NaliBase')).toBeTruthy();
    expect(screen.getByText('Where do you want to go?')).toBeTruthy();
    const quick = within(screen.getByRole('navigation', { name: 'Creator quick actions' }));
    expect(quick.getByRole('link', { name: /Start Recording/ }).getAttribute('href')).toBe('/studio');
    expect(quick.getByRole('link', { name: /My Sessions/ }).getAttribute('href')).toBe('/projects-summary');
    expect(quick.getByRole('link', { name: /Messages/ }).getAttribute('href')).toBe('/messages');
    for (const [world, label, path] of [
      ['CONNECT', 'Messages', '/messages'],
      ['CREATE', 'Studio', '/studio'],
      ['DISCOVER', 'Explore', '/explore'],
      ['SHARE', 'File Vault', '/files'],
      ['VISUALIZE', 'Video Lab', '/music-video-generator'],
      ['VISUALIZE', 'Cover Art', '/cover-art'],
      ['COMPETE', 'Challenges', '/challenges'],
    ]) {
      const group = screen.getByRole('heading', { name: world, exact: true }).closest('section');
      const link = Array.from(group.querySelectorAll('a')).find(item => item.textContent.trim() === label);
      expect(link?.getAttribute('href')).toBe(path);
    }
  }, 15000);

  it.each([
    ['connect', '/messages'],
    ['create', '/studio'],
    ['discover', '/explore'],
    ['share', '/files'],
    ['visualize', '/music-video-generator'],
    ['compete', '/challenges'],
  ])('redirects a legacy %s bookmark directly to its primary tool', async (world, destination) => {
    function LocationProbe() {
      const location = useLocation();
      return <div>{location.pathname + location.search + location.hash}</div>;
    }
    render(
      <MemoryRouter initialEntries={[`/world/${world}?source=bookmark#start`]}>
        <Routes>
          <Route path="/world/:worldId" element={<WorldHub />} />
          <Route path="*" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>
    );
    expect(await screen.findByText(`${destination}?source=bookmark#start`)).toBeTruthy();
  });

  it('shows visible desktop login and signup entry points for anonymous users', async () => {
    renderWithProviders(<DesktopNav />);

    expect(screen.getByRole('link', { name: 'Log in' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Sign up' })).toBeTruthy();
  });

  it('moves between simple feature tabs on mobile', async () => {
    renderWithProviders(<MobileNavHarness />);

    fireEvent.click(screen.getByRole('button', { name: 'Messages' }));
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/messages'));

    fireEvent.click(screen.getByRole('button', { name: 'Explore' }));
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/explore'));

    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/'));
  });

  it.each([
    [0, 'Home destination'],
    [1, 'Previous app page'],
  ])('uses the in-app history depth %i for the mobile Back button', async (idx, expected) => {
    const previousState = window.history.state;
    window.history.replaceState({ idx }, '');
    try {
      renderWithProviders(<Routes>
        <Route path="/" element={<div>Home destination</div>} />
        <Route path="/explore" element={<div>Previous app page</div>} />
        <Route path="/pricing" element={<MobileHeader />} />
      </Routes>, ['/explore', '/pricing?source=shared']);
      fireEvent.click(screen.getByRole('button', { name: 'Back', exact: true }));
      await screen.findByText(expected);
    } finally {
      window.history.replaceState(previousState, '');
    }
  });

  it.each([
    ['/playlist/example', 'Playlists'],
    ['/challenge/example/leaderboard', 'Challenges'],
    ['/meetings/example', 'Meetings'],
    ['/battles/example', 'Live Battles'],
    ['/studio-editor', 'Studio Editor'],
  ])('shows the owning section for %s in the mobile header, menu, and tabs', (path, label) => {
    renderWithProviders(<><MobileHeader /><MobileNav /></>, [path]);
    expect(screen.getByRole('heading', { name: label })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'More' }).getAttribute('aria-current')).toBe('page');
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    const active = screen.getByRole('dialog').querySelectorAll('[aria-current="page"]');
    expect(active.length).toBe(1);
    expect(active[0].textContent).toContain(label);
  });

  it('finds features by name or description and opens the selected page', async () => {
    renderWithProviders(<Routes>
      <Route path="/" element={<MobileHeader />} />
      <Route path="/files" element={<div>File vault opened</div>} />
    </Routes>);
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    const search = screen.getByRole('searchbox', { name: 'Find a feature' });
    fireEvent.change(search, { target: { value: ' QUICK RECORD ' } });
    expect(screen.getByRole('button', { name: /Quick Record/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Files Your file/ })).toBeNull();
    fireEvent.change(search, { target: { value: 'zzzzzz' } });
    expect(screen.getByText('No matching features.')).toBeTruthy();
    fireEvent.change(search, { target: { value: 'transfers' } });
    fireEvent.click(screen.getByRole('button', { name: /Files Your file/ }));
    await screen.findByText('File vault opened');
  });

  it.each([
    ['Nali Transfer', '/files?view=transfer'],
    ['Battle Arena', '/battles'],
    ['Meeting Hub', '/meetings'],
    ['Music Video Lab', '/music-video-generator'],
    ['Cover Art Creator', '/cover-art'],
  ])('opens the matching destination for %s', async (query, expected) => {
    function Destination() {
      const { pathname, search } = useLocation();
      return <output>{pathname + search}</output>;
    }
    renderWithProviders(<Routes><Route path="/" element={<MobileHeader />} /><Route path="*" element={<Destination />} /></Routes>);
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: query } });
    fireEvent.click(screen.getByRole('dialog').querySelector('button[aria-current], button.ui-hover.w-full'));
    await screen.findByText(expected);
  });

  it('shows the mobile header menu and anonymous login affordance', async () => {
    renderWithProviders(
      <Routes>
        <Route path="/" element={<MobileHeader />} />
      </Routes>
    );

    expect(screen.getAllByRole('button', { name: /Log in/i }).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    expect(screen.getByText('Discover')).toBeTruthy();
    expect(screen.getByText('Create')).toBeTruthy();
  });

  it('completes the welcome tour and navigates directly to Studio', async () => {
    mockAuthState.current = {
      user: { id: 'user-1' },
      isAuthenticated: true,
      logout: vi.fn(),
    };
    mockBase44.functions.invoke.mockResolvedValueOnce({
      data: {
        success: true,
        action: 'update_my_profile',
        userId: 'user-1',
        updatedFields: ['welcome_tour_completed'],
      },
    });

    renderWithProviders(
      <Routes>
        <Route path="/" element={<WelcomeTour open onClose={() => {}} />} />
        <Route path="/studio" element={<div>Studio Page</div>} />
      </Routes>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Record in Studio' }));
    await screen.findByText('Studio Page');
    expect(mockBase44.functions.invoke).toHaveBeenCalledWith('updateMyProfile', { welcome_tour_completed: true });
  });

  it('allows navigation after optional welcome preference save rejects', async () => {
    mockAuthState.current = { ...mockAuthState.current, user: { id: 'user-1' }, isAuthenticated: true };
    mockBase44.functions.invoke.mockRejectedValueOnce(new Error('Offline'));
    renderWithProviders(<Routes>
      <Route path="/" element={<WelcomeTour open onClose={() => {}} />} />
      <Route path="/messages" element={<div>Messages opened</div>} />
    </Routes>);
    fireEvent.click(screen.getByRole('button', { name: 'Send a message' }));
    await screen.findByText('Messages opened');
    expect(mockBase44.functions.invoke).toHaveBeenCalledTimes(1);
  });

  it('does not block file sharing when optional welcome preference times out', async () => {
    vi.useFakeTimers();
    try {
      mockAuthState.current = { ...mockAuthState.current, user: { id: 'user-1' }, isAuthenticated: true };
      mockBase44.functions.invoke.mockImplementationOnce(() => new Promise(() => {}));
      renderWithProviders(<Routes>
        <Route path="/" element={<WelcomeTour open onClose={() => {}} />} />
        <Route path="/files" element={<div>Files opened</div>} />
      </Routes>);
      fireEvent.click(screen.getByRole('button', { name: 'Share files' }));
      await act(async () => { await vi.advanceTimersByTimeAsync(1500); });
      expect(screen.getByText('Files opened')).toBeTruthy();
      expect(mockBase44.functions.invoke).toHaveBeenCalledTimes(1);
    } finally { vi.useRealTimers(); }
  });

  it('registers push support without prompting for permission automatically', async () => {
    vi.useFakeTimers();
    try {
      mockBase44.auth.me.mockResolvedValue({ id: 'user-1' });

      renderWithProviders(<NotificationBell />);

      expect(screen.getByRole('button', { name: 'Notifications' })).toBeTruthy();
      await Promise.resolve();
      expect(mockPush.registerServiceWorker).toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(3000);
      expect(mockPush.requestPushPermission).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});