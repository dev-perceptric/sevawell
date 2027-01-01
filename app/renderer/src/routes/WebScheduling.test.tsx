import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Booking, WebAccount } from '@/lib/web';

vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });

const auth = (connected: boolean) => ({
  status: { data: { connected }, isPending: false, error: null },
  connect: { error: null, isPending: false, mutate: vi.fn() },
  disconnect: { error: null, isPending: false, mutate: vi.fn() },
  cancel: { mutate: vi.fn() },
});
vi.mock('@/hooks/useCalendarEvents', () => ({ useGoogleCalendarAuth: () => auth(true), useOutlookCalendarAuth: () => auth(false) }));
vi.mock('@/components/MeetingsShell', () => ({ MeetingsShell: ({ children }: { children: React.ReactNode }) => <main>{children}</main> }));

const { WebScheduling } = await import('./WebScheduling');
const saveBooking = vi.fn<WebAccount['saveBooking']>();

function open(booking: Booking, on = true) {
  const me = { calendar: { on, owner: true }, user: { id: 'u', name: 'Maya Chen', email: 'maya@example.com' } };
  window.sevawell = { mode: 'account', me, booking: async () => booking, saveBooking } as unknown as WebAccount;
  render(<QueryClientProvider client={new QueryClient()}><WebScheduling /></QueryClientProvider>);
}

beforeEach(() => {
  saveBooking.mockReset();
  saveBooking.mockImplementation(async (page) => ({ page, link: 'https://app.example/book/maya', calendars: ['google'] }));
});

describe('WebScheduling', () => {
  it('points to the account page until calendars are on', () => {
    open({ page: null, link: '', calendars: [] }, false);
    expect(screen.getByRole('button', { name: 'Open your account page' })).toBeTruthy();
  });

  it('asks for a calendar first', async () => {
    open({ page: null, link: '', calendars: [] });
    expect(await screen.findByText(/Connect your calendar first/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Turn on booking' })).toBeNull();
  });

  it('turns booking on with what was filled in, then off again', async () => {
    open({ page: null, link: '', calendars: ['google'] });
    fireEvent.click(await screen.findByRole('switch', { name: 'Friday' }));
    fireEvent.change(screen.getByLabelText('Monday, from'), { target: { value: '10:00' } });
    fireEvent.change(screen.getByLabelText('Length of visit 1'), { target: { value: '60' } });
    fireEvent.click(screen.getByRole('button', { name: 'Remove visit 2' }));
    fireEvent.change(screen.getByLabelText('How soon can people book?'), { target: { value: '48' } });
    fireEvent.click(screen.getByRole('button', { name: 'Turn on booking' }));
    await screen.findByText(/Booking is on. Your link/);
    const sent = saveBooking.mock.calls[0][0];
    expect(sent).toMatchObject({ on: true, name: 'Maya Chen', calendar: 'google', notice: 48, types: [{ id: 'first', name: 'First visit', minutes: 60, video: false }] });
    expect(sent.hours.map(({ day }) => day).sort()).toEqual([1, 2, 3, 4]);
    expect(sent.hours.find(({ day }) => day === 1)?.start).toBe('10:00');
    expect(screen.getByDisplayValue('https://app.example/book/maya')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Turn off booking' }));
    await waitFor(() => expect(saveBooking.mock.calls[1]?.[0].on).toBe(false));
  });

  it('keeps what was typed when saving fails', async () => {
    open({ page: null, link: '', calendars: ['google'] });
    saveBooking.mockRejectedValue(new Error('Your calendar couldn’t be checked.'));
    fireEvent.change(await screen.findByLabelText('Your name or clinic'), { target: { value: 'Maya at the clinic' } });
    fireEvent.click(screen.getByRole('button', { name: 'Turn on booking' }));
    expect((await screen.findByRole('alert')).textContent).toContain('couldn’t be checked');
    expect(screen.getByDisplayValue('Maya at the clinic')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Turn on booking' })).toBeTruthy();
  });
});
