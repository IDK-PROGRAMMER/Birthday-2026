// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

const decryptLetter = vi.hoisted(() => vi.fn());
vi.mock('../src/lib/decryptLetter', () => ({ decryptLetter }));
import App from '../src/App';

vi.mock('../src/components/Sunflower', () => ({
  Sunflower: () => <div aria-label="Sunflower renderer" />,
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  window.history.replaceState(null, '', '/');
});

test('shows the exact waiting prompt and one tap moves to home', () => {
  render(<App />);

  const waitingScreen = screen.getByText('Tap to begin... 😇');
  expect(waitingScreen).toBeTruthy();

  fireEvent.click(waitingScreen);
  fireEvent.transitionEnd(waitingScreen.closest('.tap-screen'), {
    propertyName: 'opacity',
  });

  expect(screen.queryByText('Tap to begin... 😇')).toBeNull();
  expect(screen.getByRole('main', { name: 'Home' })).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'happy birthday hasiniiii!!!!' })).toBeTruthy();
  expect(screen.getByPlaceholderText('Type the password')).toBeTruthy();
});

test('refreshing on the letter hash returns to the waiting screen', () => {
  window.history.replaceState(null, '', '/#/letter');

  render(<App />);

  expect(screen.getByText('Tap to begin... 😇')).toBeTruthy();
  expect(window.location.hash).toBe('');
});

test('Back from the letter returns to the home page', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ data: 'dummy' }) }));
  decryptLetter.mockResolvedValue('Dummy letter text');
  render(<App />);

  const prompt = screen.getByText('Tap to begin... 😇');
  fireEvent.click(prompt);
  fireEvent.transitionEnd(prompt.closest('.tap-screen'), { propertyName: 'opacity' });
  fireEvent.change(screen.getByPlaceholderText('Type the password'), {
    target: { value: 'DummyPassword123' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Submit password' }));

  await screen.findByText('Dummy letter text');
  await screen.findByRole('button', { name: 'Back' });
  fireEvent.click(screen.getByRole('button', { name: 'Back' }));

  expect(screen.getByRole('main', { name: 'Home' })).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'happy birthday hasiniiii!!!!' })).toBeTruthy();
});
