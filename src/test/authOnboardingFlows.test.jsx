// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import Login from '@/pages/Login';
import Register from '@/pages/Register';
import Onboarding from '@/pages/Onboarding';
import ForgotPassword from '@/pages/ForgotPassword';
import ResetPassword from '@/pages/ResetPassword';
import ProtectedRoute from '@/components/ProtectedRoute';

const mockBase44 = vi.hoisted(() => ({
  functions: { invoke: vi.fn() },
  auth: {
    loginViaEmailPassword: vi.fn(),
    loginWithProvider: vi.fn(),
    register: vi.fn(),
    verifyOtp: vi.fn(),
    resendOtp: vi.fn(),
    updateMe: vi.fn(),
    resetPasswordRequest: vi.fn(),
    resetPassword: vi.fn(),
    me: vi.fn(),
    setToken: vi.fn(),
  },
}));

const mockAuthState = vi.hoisted(() => ({
  current: {
    user: null,
    isAuthenticated: false,
    isLoadingAuth: false,
    isLoadingPublicSettings: false,
    authChecked: true,
    authError: null,
    checkUserAuth: vi.fn(),
  },
}));

const mockToast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  warning: vi.fn(),
  info: vi.fn(),
}));

const mockToastObject = vi.hoisted(() => vi.fn());

const mockLoginWithMfa = vi.hoisted(() => vi.fn());
const mockSignInWithProvider = vi.hoisted(() => vi.fn());

vi.mock('@/api/base44Client', () => ({ base44: mockBase44 }));
vi.mock('@/lib/authMfa', () => ({ loginWithMfa: mockLoginWithMfa }));
vi.mock('@/lib/authMfaFlow', () => ({ signInWithProvider: mockSignInWithProvider }));
vi.mock('@/components/AuthLayout', () => ({
  default: ({ title, subtitle, footer, children }) => (
    <div>
      <h1>{title}</h1>
      <p>{subtitle}</p>
      {children}
      {footer}
    </div>
  ),
}));
vi.mock('@/components/GoogleIcon', () => ({ default: () => <span>GoogleIcon</span> }));
vi.mock('sonner', () => ({ toast: mockToast }));
vi.mock('@/components/ui/use-toast', () => ({ toast: mockToastObject }));
vi.mock('@/components/onboarding/OnboardingNaliGuide', () => ({ default: () => <div data-testid="nali-guide" /> }));
vi.mock('@/components/ui/input-otp', () => ({
  InputOTP: ({ value, onChange }) => (
    <input aria-label="OTP" value={value} onChange={(event) => onChange(event.target.value)} />
  ),
  InputOTPGroup: ({ children }) => <div>{children}</div>,
  InputOTPSlot: () => null,
}));
vi.mock('@/lib/AuthContext', () => ({
  AuthProvider: ({ children }) => children,
  useAuth: () => mockAuthState.current,
}));
vi.mock('@/hooks/useSubscription', () => ({
  useSubscription: () => ({
    subscription: {
      plan: 'free',
      status: 'inactive',
      hasAccess: false,
      hasPending: false,
      currentPeriodEnd: null,
    },
    hasAccess: false,
    isLoading: false,
    isPro: false,
    isProFilesharing: false,
    isTrialActive: false,
    refetch: vi.fn(),
  }),
}));

const renderInRouter = (ui, initialEntries = ['/']) =>
  render(<MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>);

describe('auth and onboarding flows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    localStorage.clear();
    mockAuthState.current = {
      user: null,
      isAuthenticated: false,
      isLoadingAuth: false,
      isLoadingPublicSettings: false,
      authChecked: true,
      authError: null,
      checkUserAuth: vi.fn(),
    };
  });

  afterEach(() => {
    cleanup();
    delete window.Capacitor;
  });

  it('persists a successful email/password login before redirecting', async () => {
    mockLoginWithMfa.mockResolvedValueOnce({ access_token: 'session-token' });
    localStorage.setItem('last_activity', '1');

    renderInRouter(<Login />);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'user@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'sample-pass' } });
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }));

    await waitFor(() => {
      expect(localStorage.getItem('base44_access_token')).toBe('session-token');
      expect(Number(localStorage.getItem('last_activity'))).toBeGreaterThan(1);
      expect(mockBase44.auth.setToken).toHaveBeenCalledWith('session-token');
    });
  });

  it('shows login errors and guidance for invalid credentials', async () => {
    mockLoginWithMfa.mockRejectedValueOnce(new Error('Invalid email or password'));

    renderInRouter(<Login />);

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'bad@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrongpass' } });
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }));

    await screen.findByText('Invalid email or password.');
    expect(screen.getByText(/If you originally signed up with Google/)).toBeTruthy();
    expect(mockToast.error).toHaveBeenCalledWith('Invalid email or password.');
  });

  it('shows Google sign-in entry points on login and register and launches provider auth', () => {
    localStorage.setItem('base44_access_token', 'stale-token');
    localStorage.setItem('last_activity', '1');
    sessionStorage.setItem('base44_token', 'stale-token');

    const { unmount } = renderInRouter(<Login />);

    fireEvent.click(screen.getByRole('button', { name: /Continue with Google/i }));
    expect(localStorage.getItem('base44_access_token')).toBeNull();
    expect(Number(localStorage.getItem('last_activity'))).toBeGreaterThan(1);
    expect(sessionStorage.getItem('base44_token')).toBeNull();
    expect(mockSignInWithProvider).toHaveBeenCalledWith('google', '/');

    unmount();
    renderInRouter(<Register />);

    fireEvent.click(screen.getByRole('button', { name: /Join free with Google/i }));
    expect(sessionStorage.getItem('is_new_user')).toBe('true');
    expect(mockSignInWithProvider).toHaveBeenLastCalledWith('google', '/');
  });

  it('offers only email account access inside the iOS app', () => {
    window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios' };

    const { unmount } = renderInRouter(<Login />);
    expect(screen.getByLabelText('Email')).toBeTruthy();
    expect(screen.getByLabelText('Password')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Continue with Google/i })).toBeNull();
    unmount();

    renderInRouter(<Register />);
    expect(screen.getByLabelText('Email')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Join free with Google/i })).toBeNull();
    expect(screen.getByText(/Create your account with email/)).toBeTruthy();
  });

  it('shows live password recommendations without inventing a mandatory server policy', async () => {
    renderInRouter(<Register />);
    expect(screen.getByText('Recommended password checklist')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'ExampleStrong!42' } });
    expect(screen.getAllByText('Met:')).toHaveLength(4);
    expect(screen.queryByText('Not yet met:')).toBeNull();
  });

  it('blocks registration when passwords do not match', async () => {
    renderInRouter(<Register />);

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'new@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'pass12345' } });
    fireEvent.change(screen.getByLabelText('Confirm Password'), { target: { value: 'different' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    await screen.findByText('Passwords do not match');
    expect(mockBase44.auth.register).not.toHaveBeenCalled();
  });

  it('transitions into OTP verification and supports failed verify plus resend', async () => {
    mockBase44.auth.register.mockResolvedValueOnce(undefined);
    mockBase44.auth.verifyOtp.mockRejectedValueOnce(new Error('Invalid verification code'));
    mockBase44.auth.resendOtp.mockResolvedValueOnce(undefined);

    renderInRouter(<Register />);

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'new@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'pass12345' } });
    fireEvent.change(screen.getByLabelText('Confirm Password'), { target: { value: 'pass12345' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    await screen.findByText('Verify your email');
    fireEvent.change(screen.getByLabelText('OTP'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verify' }));

    await screen.findByText('That verification code is invalid. Check the code and try again.');

    const resendButton = screen.getByRole('button', { name: /Resend in 30s/i });
    expect(resendButton.disabled).toBe(true);
    expect(mockBase44.auth.resendOtp).not.toHaveBeenCalled();
  });

  it('keeps the email and verification step after an expired code', async () => {
    mockBase44.auth.verifyOtp.mockRejectedValueOnce(new Error('Verification code expired'));
    mockBase44.auth.resendOtp.mockResolvedValueOnce(undefined);
    renderInRouter(<Register />);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'new@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'I already have a verification code' }));
    fireEvent.change(screen.getByLabelText('OTP'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verify' }));

    await screen.findByRole('alert');
    expect(screen.getByRole('button', { name: 'Verify' }).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Get a new verification code' }));
    await screen.findByRole('button', { name: 'Resend in 30s' });
    expect(mockBase44.auth.resendOtp).toHaveBeenCalledWith('new@example.com');
    expect(screen.getByText('We sent a code to new@example.com')).toBeTruthy();
    expect(mockBase44.auth.register).not.toHaveBeenCalled();
  });

  it('sends one resend request across repeated taps and allows retry after failure', async () => {
    let rejectRequest;
    mockBase44.auth.resendOtp.mockReset();
    mockBase44.auth.resendOtp.mockImplementationOnce(() => new Promise((resolve, reject) => { rejectRequest = reject; }));
    mockBase44.auth.resendOtp.mockResolvedValueOnce(undefined);
    renderInRouter(<Register />);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'new@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'I already have a verification code' }));
    const resend = screen.getByRole('button', { name: 'Resend code' });
    fireEvent.click(resend);
    fireEvent.click(resend);
    expect(resend.disabled).toBe(true);
    expect(mockBase44.auth.resendOtp).toHaveBeenCalledTimes(1);
    rejectRequest(new Error('Temporary network failure'));
    fireEvent.click(await screen.findByRole('button', { name: 'Resend code' }));
    await screen.findByRole('button', { name: 'Resend in 30s' });
    expect(mockBase44.auth.resendOtp).toHaveBeenCalledTimes(2);
  });

  it('offers login after successful verification when no session was issued', async () => {
    mockBase44.auth.verifyOtp.mockResolvedValueOnce({});
    renderInRouter(<Register />);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'verified@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'I already have a verification code' }));
    fireEvent.change(screen.getByLabelText('OTP'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verify' }));
    await screen.findByText('Email verified');
    expect(screen.getByRole('link', { name: 'Log in' }).getAttribute('href')).toMatch(/^\/login\?returnTo=/);
    expect(screen.queryByRole('button', { name: 'Verify' })).toBeNull();
    expect(mockBase44.auth.setToken).not.toHaveBeenCalled();
  });

  it('lets a user correct their email address without verifying a wrong inbox', async () => {
    mockBase44.auth.register.mockResolvedValueOnce(undefined);
    renderInRouter(<Register />);

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'typo@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'pass12345' } });
    fireEvent.change(screen.getByLabelText('Confirm Password'), { target: { value: 'pass12345' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    await screen.findByText('Verify your email');
    fireEvent.click(screen.getByRole('button', { name: 'Change email address' }));
    expect(screen.getByLabelText('Email').value).toBe('typo@example.com');
    expect(screen.getByRole('button', { name: 'Create account' })).toBeTruthy();
    expect(mockBase44.auth.verifyOtp).not.toHaveBeenCalled();
    expect(mockBase44.auth.resendOtp).not.toHaveBeenCalled();
  });

  it('lets a returning signup user enter a previously issued code without registering again', async () => {
    renderInRouter(<Register />);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'previous@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'I already have a verification code' }));
    await screen.findByText('Verify your email');
    expect(mockBase44.auth.register).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('OTP'), { target: { value: '123456' } });
    mockBase44.auth.verifyOtp.mockRejectedValueOnce(new Error('Invalid verification code'));
    fireEvent.click(screen.getByRole('button', { name: 'Verify' }));
    await screen.findByText('That verification code is invalid. Check the code and try again.');
    expect(mockBase44.auth.verifyOtp).toHaveBeenCalledWith({ email: 'previous@example.com', otpCode: '123456' });
  });

  it('requires a plausible email before showing the return-to-verification screen', async () => {
    renderInRouter(<Register />);
    fireEvent.click(screen.getByRole('button', { name: 'I already have a verification code' }));
    await screen.findByText('Enter the email address where your verification code was sent.');
    expect(mockBase44.auth.verifyOtp).not.toHaveBeenCalled();
  });

  it('requires display name before onboarding can complete', async () => {
    mockAuthState.current = {
      ...mockAuthState.current,
      user: { id: '507f1f77bcf86cd799439011', display_name: '', full_name: '', birthdate: '', bio: '', location: '' },
      isAuthenticated: true,
    };

    renderInRouter(<Onboarding />);
    fireEvent.click(screen.getByRole('button', { name: 'Enter NaliBase' }));

    const displayName = screen.getByRole('textbox', { name: /display name/i });
    const error = await screen.findByText('Please enter your display name.');
    expect(displayName.getAttribute('aria-invalid')).toBe('true');
    expect(displayName.getAttribute('aria-describedby').split(' ')).toContain(error.id);
    expect(document.activeElement).toBe(displayName);
    fireEvent.change(displayName, { target: { value: 'New Name' } });
    expect(screen.queryByText('Please enter your display name.')).toBeNull();
    expect(mockBase44.functions.invoke).not.toHaveBeenCalled();
  });

  it('restores a display-name draft in the same tab without storing optional personal details', () => {
    mockAuthState.current = {...mockAuthState.current, user: { id: 'draft-account', full_name: 'Original' }, isAuthenticated: true};
    const first = renderInRouter(<Onboarding />);
    fireEvent.change(screen.getByRole('textbox', { name: /display name/i }), {target: {value: 'Saved Artist'}});
    expect(JSON.parse(sessionStorage.getItem('nali:onboarding:name:draft-account')).name).toBe('Saved Artist');
    first.unmount();
    renderInRouter(<Onboarding />);
    expect(screen.getByRole('textbox', { name: /display name/i }).value).toBe('Saved Artist');
  });

  it('keeps in-progress setup edits on account refresh and resets them for another user', () => {
    const user = { id: 'first', full_name: 'First Artist' };
    mockAuthState.current = { ...mockAuthState.current, user, isAuthenticated: true };
    const { rerender } = renderInRouter(<Onboarding />);
    const name = () => screen.getByRole('textbox', { name: /display name/i });
    fireEvent.change(name(), { target: { value: 'My stage name' } });
    fireEvent.click(screen.getByRole('button', { name: 'Optional profile details' }));
    fireEvent.change(screen.getByLabelText(/Bio/), { target: { value: 'My draft bio' } });

    mockAuthState.current.user = { ...user };
    rerender(<MemoryRouter><Onboarding /></MemoryRouter>);
    expect(name().value).toBe('My stage name');
    expect(screen.getByLabelText(/Bio/).value).toBe('My draft bio');

    mockAuthState.current.user = { id: 'second', full_name: 'Second Artist' };
    rerender(<MemoryRouter><Onboarding /></MemoryRouter>);
    expect(name().value).toBe('Second Artist');
    fireEvent.click(screen.getByRole('button', { name: 'Optional profile details' }));
    expect(screen.getByLabelText(/Bio/).value).toBe('');
  });

  it('ignores an old account save response after switching accounts', async () => {
    let resolveFirst;
    const firstSave = new Promise(resolve => { resolveFirst = resolve; });
    mockBase44.functions.invoke.mockReturnValueOnce(firstSave);
    mockAuthState.current = {
      ...mockAuthState.current,
      user: { id: 'account-first', full_name: 'First Artist' },
      isAuthenticated: true,
      checkUserAuth: vi.fn(),
    };
    const { rerender } = renderInRouter(<Onboarding />);
    fireEvent.click(screen.getByRole('button', { name: 'Enter NaliBase' }));
    expect(mockBase44.functions.invoke).toHaveBeenCalledTimes(1);
    mockAuthState.current = {
      ...mockAuthState.current,
      user: { id: 'account-second', full_name: 'Second Artist' },
    };
    rerender(<MemoryRouter><Onboarding /></MemoryRouter>);
    expect(screen.getByRole('textbox', { name: /display name/i }).value).toBe('Second Artist');
    expect(screen.getByRole('button', { name: 'Enter NaliBase' }).disabled).toBe(false);
    await act(async () => {
      resolveFirst({ data: { success: true, action: 'complete_onboarding', userId: 'account-first', onboardingCompleted: true } });
      await firstSave;
    });
    expect(mockBase44.functions.invoke).toHaveBeenCalledTimes(1);
    expect(mockAuthState.current.checkUserAuth).not.toHaveBeenCalled();
    expect(screen.queryByText(/Your profile is saved/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Enter NaliBase' }).disabled).toBe(false);
  });

  it('ignores a rejected save from the previous account and allows the next account to submit', async () => {
    let rejectFirst;
    const firstSave = new Promise((_, reject) => { rejectFirst = reject; });
    mockBase44.functions.invoke.mockReturnValueOnce(firstSave);
    const first = { id: 'account-first', full_name: 'First Artist' };
    mockAuthState.current = { ...mockAuthState.current, user: first, isAuthenticated: true, checkUserAuth: vi.fn() };
    const { rerender } = renderInRouter(<Onboarding />);
    fireEvent.click(screen.getByRole('button', { name: 'Enter NaliBase' }));
    expect(mockBase44.functions.invoke).toHaveBeenCalledTimes(1);
    mockAuthState.current = { ...mockAuthState.current, user: { id: 'account-second', full_name: 'Second Artist' } };
    rerender(<MemoryRouter><Onboarding /></MemoryRouter>);
    const nextSubmit = screen.getByRole('button', { name: 'Enter NaliBase' });
    expect(nextSubmit.disabled).toBe(false);
    await act(async () => {
      rejectFirst(new Error('Old account network failure'));
      await firstSave.catch(() => {});
    });
    expect(screen.queryByText('Old account network failure')).toBeNull();
    expect(nextSubmit.disabled).toBe(false);
    expect(mockAuthState.current.checkUserAuth).not.toHaveBeenCalled();
    mockBase44.functions.invoke.mockResolvedValueOnce({ data: { success: true, action: 'complete_onboarding', userId: 'account-second', onboardingCompleted: true } });
    mockAuthState.current.checkUserAuth.mockResolvedValueOnce({ id: 'account-second', onboarding_completed: true });
    fireEvent.click(nextSubmit);
    await waitFor(() => expect(mockBase44.functions.invoke).toHaveBeenCalledTimes(2));
    expect(mockBase44.functions.invoke).toHaveBeenLastCalledWith('completeOnboarding', expect.objectContaining({ display_name: 'Second Artist' }));
  });

  it('places the single submit action after the last visible setup field', () => {
    mockAuthState.current.user = { id: 'new-artist', full_name: 'Artist' };
    mockAuthState.current.isAuthenticated = true;
    renderInRouter(<Onboarding />);
    const toggle = screen.getByRole('button', { name: 'Optional profile details' });
    const submit = () => screen.getByRole('button', { name: 'Enter NaliBase' });
    expect(submit().compareDocumentPosition(toggle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(toggle);
    const location = screen.getByLabelText(/Location/);
    expect(location.compareDocumentPosition(submit()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(toggle);
    expect(submit().compareDocumentPosition(toggle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('removes an invalid optional birthdate while preserving the other profile edits', async () => {
    mockAuthState.current.user = { id: 'new-artist', full_name: 'Artist' };
    mockAuthState.current.isAuthenticated = true;
    mockBase44.functions.invoke.mockResolvedValueOnce({ data: { error: 'Temporary failure' } });
    renderInRouter(<Onboarding />);
    fireEvent.click(screen.getByRole('button', { name: 'Optional profile details' }));
    const birthdate = screen.getByLabelText(/Birthdate/);
    fireEvent.change(birthdate, { target: { value: '2999-01-01' } });
    fireEvent.change(screen.getByLabelText(/Bio/), { target: { value: 'Artist bio' } });
    fireEvent.change(screen.getByLabelText(/Location/), { target: { value: 'South Bend' } });
    const submit = screen.getByRole('button', { name: 'Enter NaliBase' });
    fireEvent.click(submit);
    fireEvent.click(await screen.findByRole('button', { name: 'Remove birthdate' }));
    expect(birthdate.value).toBe('');
    expect(birthdate.getAttribute('aria-invalid')).toBe('false');
    expect(mockBase44.functions.invoke).not.toHaveBeenCalled();
    fireEvent.click(submit);
    await screen.findByText('Temporary failure');
    expect(mockBase44.functions.invoke).toHaveBeenCalledWith('completeOnboarding', {
      display_name: 'Artist', birthdate: '', bio: 'Artist bio', location: 'South Bend',
    });
  });

  it('matches the stored profile limits and shows remaining space for a long bio', () => {
    mockAuthState.current.user = { id: 'artist', full_name: 'Artist' };
    mockAuthState.current.isAuthenticated = true;
    renderInRouter(<Onboarding />);
    fireEvent.click(screen.getByRole('button', { name: 'Optional profile details' }));
    const bio = screen.getByLabelText(/Bio/);
    expect(bio.maxLength).toBe(2000);
    expect(screen.getByLabelText(/Display Name/).maxLength).toBe(120);
    expect(screen.getByLabelText(/Location/).maxLength).toBe(200);
    fireEvent.change(bio, { target: { value: 'a'.repeat(1995) } });
    expect(screen.getByText('5 of 2000 characters left.')).toBeTruthy();
    fireEvent.change(bio, { target: { value: 'a'.repeat(2000) } });
    expect(screen.getByText('2000-character limit reached.')).toBeTruthy();
  });

  it('sends one onboarding request when the submit action fires twice before React updates', async () => {
    const userId = '507f1f77bcf86cd799439012';
    mockAuthState.current = {
      ...mockAuthState.current,
      user: { id: userId, full_name: 'New Artist', onboarding_completed: false },
      isAuthenticated: true,
      checkUserAuth: vi.fn().mockResolvedValue({ id: userId, onboarding_completed: true }),
    };
    let resolveSave;
    mockBase44.functions.invoke.mockImplementationOnce(() => new Promise(resolve => { resolveSave = resolve; }));
    renderInRouter(<Onboarding />);
    const submit = screen.getByRole('button', { name: 'Enter NaliBase' });
    fireEvent.submit(submit.closest('form'));
    fireEvent.submit(submit.closest('form'));
    expect(mockBase44.functions.invoke).toHaveBeenCalledTimes(1);
    resolveSave({ data: { success: true, action: 'complete_onboarding', userId, onboardingCompleted: true } });
    await waitFor(() => expect(mockAuthState.current.checkUserAuth).toHaveBeenCalledTimes(1));
  });

  it('saves onboarding profile data and refreshes auth state', async () => {
    const checkUserAuth = vi.fn().mockResolvedValue({ id: '507f1f77bcf86cd799439012', onboarding_completed: true });
    mockAuthState.current = {
      ...mockAuthState.current,
      user: { id: '507f1f77bcf86cd799439012', display_name: '', full_name: 'New User', birthdate: '', bio: '', location: '' },
      isAuthenticated: true,
      checkUserAuth,
    };
    mockBase44.functions.invoke.mockResolvedValueOnce({ data: {
      success: true,
      action: 'complete_onboarding',
      userId: '507f1f77bcf86cd799439012',
      onboardingCompleted: true,
    } });

    const { container } = renderInRouter(<Onboarding />);
    fireEvent.change(screen.getByPlaceholderText('What should we call you?'), { target: { value: 'Fresh Artist' } });
    fireEvent.click(screen.getByRole('button', { name: 'Optional profile details' }));
    expect(screen.getByRole('button', { name: 'Optional profile details' }).getAttribute('aria-expanded')).toBe('true');
    fireEvent.change(container.querySelector('input[type="date"]'), { target: { value: '2000-01-01' } });
    fireEvent.change(screen.getByPlaceholderText('A short bio about your music (optional)'), { target: { value: 'Hello world' } });
    fireEvent.click(screen.getByRole('button', { name: 'Optional profile details' }));
    expect(screen.getByRole('button', { name: 'Optional profile details' }).getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByRole('button', { name: 'Finish with display name only' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Enter NaliBase' }));

    await waitFor(() => {
      expect(mockBase44.functions.invoke).toHaveBeenCalledWith('completeOnboarding', {
        display_name: 'Fresh Artist',
        birthdate: '2000-01-01',
        bio: 'Hello world',
        location: '',
      });
      expect(checkUserAuth).toHaveBeenCalled();
    });
  });

  it.each([
    ['/studio', '/studio'],
    ['/pricing?plan=premium&billing=monthly', '/pricing?plan=premium&billing=monthly'],
    ['/pricing?plan=premium_plus&billing=annual', '/pricing?plan=premium_plus&billing=annual'],
    ['https://evil.example/checkout', '/'],
    ['/onboarding', '/'],
  ])('returns to the safe selected destination after setup: %s', async (returnTo, expected) => {
    window.history.replaceState({}, '', '/onboarding?returnTo=' + encodeURIComponent(returnTo));
    const userId = '507f1f77bcf86cd799439012';
    mockAuthState.current = {
      ...mockAuthState.current,
      user: { id: userId, full_name: 'New Customer' },
      isAuthenticated: true,
      checkUserAuth: vi.fn().mockResolvedValue({ id: userId, onboarding_completed: true }),
    };
    mockBase44.functions.invoke.mockResolvedValueOnce({ data: {
      success: true, action: 'complete_onboarding', userId, onboardingCompleted: true,
    } });
    function Destination() {
      const location = useLocation();
      return <output data-testid="destination">{location.pathname + location.search}</output>;
    }
    renderInRouter(<><Onboarding /><Destination /></>, ['/onboarding']);
    if (expected === '/studio') expect(screen.getByText('One last step before Studio')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: expected === '/studio' ? 'Enter Studio' : 'Enter NaliBase' }));
    await waitFor(() => expect(screen.getByTestId('destination').textContent).toBe(expected));
    window.history.replaceState({}, '', '/');
  });

  it.each([
    ['/messages?view=recent#unread', '/messages?view=recent#unread'],
    ['/Onboarding/?step=1', '/'],
  ])('skips completed setup on a returning visit to %s', async (target, expected) => {
    window.history.replaceState({}, '', '/onboarding?returnTo=' + encodeURIComponent(target));
    try {
      mockAuthState.current.user = { id: 'existing', onboarding_completed: true };
      mockAuthState.current.isAuthenticated = true;
      function Destination() {
        const { pathname, search, hash } = useLocation();
        return <output>{pathname + search + hash}</output>;
      }
      renderInRouter(<Routes>
        <Route path="/onboarding" element={<Onboarding />} />
        <Route path="*" element={<Destination />} />
      </Routes>, ['/onboarding']);
      await screen.findByText(expected);
      expect(mockBase44.functions.invoke).not.toHaveBeenCalled();
    } finally {
      window.history.replaceState({}, '', '/');
    }
  });

  it('offers status verification on a slow setup without submitting again', async () => {
    vi.useFakeTimers();
    try {
      const id = 'slow-artist';
      let resolveSave;
      mockAuthState.current = { ...mockAuthState.current, user: { id, full_name: 'Artist' }, isAuthenticated: true,
        checkUserAuth: vi.fn().mockResolvedValue({ id, onboarding_completed: true }) };
      mockBase44.functions.invoke.mockImplementationOnce(() => new Promise(resolve => { resolveSave = resolve; }));
      renderInRouter(<Onboarding />);
      fireEvent.click(screen.getByRole('button', { name: 'Enter NaliBase' }));
      await act(async () => { await vi.advanceTimersByTimeAsync(10000); });
      expect(screen.getByText(/Setup is taking longer than expected/)).toBeTruthy();
      await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Check setup status' })); });
      expect(mockBase44.functions.invoke).toHaveBeenCalledTimes(1);
      expect(mockAuthState.current.checkUserAuth).toHaveBeenCalledTimes(1);
      await act(async () => { resolveSave({ data: { success: true, action: 'complete_onboarding', userId: id, onboardingCompleted: true } }); });
      expect(mockAuthState.current.checkUserAuth).toHaveBeenCalledTimes(1);
    } finally { vi.useRealTimers(); }
  });

  it('retries the session without saving the profile again', async () => {
    const id = '507f1f77bcf86cd799439012';
    const checkUserAuth = vi.fn()
      .mockResolvedValueOnce({ id, onboarding_completed: false })
      .mockResolvedValueOnce({ id, onboarding_completed: true });
    mockAuthState.current = {
      ...mockAuthState.current,
      user: { id, full_name: 'New Artist' },
      isAuthenticated: true,
      checkUserAuth,
    };
    mockBase44.functions.invoke.mockResolvedValueOnce({ data: {
      success: true, action: 'complete_onboarding', userId: id, onboardingCompleted: true,
    } });
    renderInRouter(<Onboarding />);
    const submit = screen.getByRole('button', { name: 'Enter NaliBase' });
    fireEvent.submit(submit.closest('form'));
    await screen.findByText(/Your profile is saved/);
    fireEvent.click(screen.getByRole('button', { name: 'Continue', exact: true }));
    await waitFor(() => expect(checkUserAuth).toHaveBeenCalledTimes(2));
    expect(mockBase44.functions.invoke).toHaveBeenCalledTimes(1);
  });

  it('explains a confirmed save when session refresh throws, then retries without saving twice', async () => {
    const id = '507f1f77bcf86cd799439012';
    const checkUserAuth = vi.fn()
      .mockRejectedValueOnce(new Error('Network request failed'))
      .mockResolvedValueOnce({ id, onboarding_completed: true });
    mockAuthState.current = {
      ...mockAuthState.current,
      user: { id, full_name: 'New Artist' },
      isAuthenticated: true,
      checkUserAuth,
    };
    mockBase44.functions.invoke.mockResolvedValueOnce({ data: {
      success: true, action: 'complete_onboarding', userId: id, onboardingCompleted: true,
    } });
    renderInRouter(<Onboarding />);
    fireEvent.click(screen.getByRole('button', { name: 'Enter NaliBase' }));
    await screen.findByText('Your profile is saved. Select Continue to retry opening NaliBase.');
    expect(screen.queryByText('Network request failed')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Continue', exact: true }));
    await waitFor(() => expect(checkUserAuth).toHaveBeenCalledTimes(2));
    expect(mockBase44.functions.invoke).toHaveBeenCalledTimes(1);
  });

  it('offers a display-name-only retry after an onboarding HTTP 400', async () => {
    const userId = '507f1f77bcf86cd799439099';
    mockAuthState.current = {
      ...mockAuthState.current,
      user: { id: userId, display_name: '', full_name: '', birthdate: '', bio: '', location: '' },
      isAuthenticated: true,
      checkUserAuth: vi.fn().mockResolvedValue({ id: userId, onboarding_completed: true }),
    };
    mockBase44.functions.invoke
      .mockRejectedValueOnce({ response: { status: 400, data: { error: 'Invalid profile' } } })
      .mockResolvedValueOnce({ data: {
        success: true, action: 'complete_onboarding', userId, onboardingCompleted: true,
      } });
    const { container } = renderInRouter(<Onboarding />);
    fireEvent.change(screen.getByPlaceholderText('What should we call you?'), { target: { value: 'Artist One' } });
    fireEvent.click(screen.getByRole('button', { name: 'Optional profile details' }));
    fireEvent.change(screen.getByPlaceholderText('A short bio about your music (optional)'), { target: { value: 'Unsaved optional bio' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enter NaliBase' }));
    await screen.findByRole('button', { name: 'Finish with display name only' });
    fireEvent.click(screen.getByRole('button', { name: 'Finish with display name only' }));
    await waitFor(() => expect(mockBase44.functions.invoke).toHaveBeenLastCalledWith('completeOnboarding', {
      display_name: 'Artist One', birthdate: '', bio: '', location: '',
    }));
  });

  it('shows generic success state for forgot password even when request fails', async () => {
    mockBase44.auth.resetPasswordRequest.mockRejectedValueOnce(new Error('hidden'));

    renderInRouter(<ForgotPassword />);
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'user@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }));

    const status = await screen.findByRole('status');
    expect(status.textContent).toContain('If an account exists for user@example.com');
    fireEvent.click(screen.getByRole('button', { name: 'Edit email address' }));
    const email = screen.getByLabelText('Email address');
    expect(email.value).toBe('user@example.com');
    expect(mockBase44.auth.resetPasswordRequest).toHaveBeenCalledTimes(1);
    fireEvent.change(email, { target: { value: 'correct@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }));
    await screen.findByText('correct@example.com');
    expect(mockBase44.auth.resetPasswordRequest).toHaveBeenLastCalledWith('correct@example.com');
  });

  it('offers a replacement link after the provider rejects an expired reset token', async () => {
    const originalUrl = window.location.href;
    window.history.replaceState({}, '', '/reset-password?token=sample&returnTo=%2Fmessages');
    try {
      mockBase44.auth.resetPassword.mockRejectedValueOnce(new Error('reset token expired'));
      renderInRouter(<ResetPassword />);
      fireEvent.change(screen.getByLabelText('New Password'), { target: { value: 'example-password' } });
      fireEvent.change(screen.getByLabelText('Confirm Password'), { target: { value: 'example-password' } });
      fireEvent.click(screen.getByRole('button', { name: 'Reset password' }));
      const replacement = await screen.findByRole('link', { name: 'Request a new link' });
      expect(replacement.getAttribute('href')).toBe('/forgot-password?returnTo=%2Fmessages');
      expect(window.location.search).not.toContain('token=');
    } finally {
      window.history.replaceState({}, '', originalUrl);
    }
  });

  it('renders the invalid reset-token recovery state', () => {
    renderInRouter(<ResetPassword />, ['/reset-password']);
    expect(screen.getByText('Invalid reset link')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Request a new link' })).toBeTruthy();
  });

  it('renders the unauthenticated element for protected routes and a banned state when needed', () => {
    const { rerender } = renderInRouter(
      <ProtectedRoute unauthenticatedElement={<div>Go to login</div>}>
        <div>Secret</div>
      </ProtectedRoute>
    );

    expect(screen.getByText('Go to login')).toBeTruthy();

    mockAuthState.current = {
      ...mockAuthState.current,
      isAuthenticated: true,
      user: { is_banned: true },
    };

    rerender(
      <MemoryRouter>
        <ProtectedRoute unauthenticatedElement={<div>Go to login</div>}>
          <div>Secret</div>
        </ProtectedRoute>
      </MemoryRouter>
    );

    expect(screen.getByText('Account Banned')).toBeTruthy();
  });
});