// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

const decryptLetter = vi.hoisted(() => vi.fn());
vi.mock('../src/lib/decryptLetter', () => ({ decryptLetter }));

import { PasswordBox } from '../src/components/PasswordBox';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

function stubEncryptedLetter() {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ salt: 'dummy' }) }));
}

test('submits the typed password and passes decrypted dummy text on success', async () => {
  stubEncryptedLetter();
  decryptLetter.mockResolvedValue('Dummy letter 🌻');
  const onSuccess = vi.fn();
  render(<PasswordBox onSuccess={onSuccess} />);

  fireEvent.change(screen.getByPlaceholderText('Type the password'), {
    target: { value: 'DummyPassword123' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Submit password' }));

  await waitFor(() => expect(onSuccess).toHaveBeenCalledWith('Dummy letter 🌻'));
  expect(decryptLetter).toHaveBeenCalledWith({ salt: 'dummy' }, 'DummyPassword123');
});

test('shows the retry message when decryption rejects a wrong-case password', async () => {
  stubEncryptedLetter();
  decryptLetter.mockRejectedValue(new Error('Unable to decrypt'));
  render(<PasswordBox onSuccess={vi.fn()} />);

  fireEvent.change(screen.getByPlaceholderText('Type the password'), {
    target: { value: 'dummypassword123' },
  });
  fireEvent.submit(screen.getByPlaceholderText('Type the password').closest('form'));

  await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Not quite, try again'));
});

test('toggles password visibility and disables mobile text correction', () => {
  render(<PasswordBox onSuccess={vi.fn()} />);
  const input = screen.getByPlaceholderText('Type the password');

  expect(input.getAttribute('autocapitalize')).toBe('none');
  expect(input.getAttribute('autocorrect')).toBe('off');
  expect(input.type).toBe('password');
  fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
  expect(input.type).toBe('text');
});
