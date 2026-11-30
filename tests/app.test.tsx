import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App from '../src/App';
import { billStore } from '../src/store/billStore';
import { catalogStore } from '../src/store/catalogStore';
import { ledgerStore } from '../src/store/ledgerStore';

describe('main screen', () => {
  beforeEach(() => {
    localStorage.clear();
    catalogStore.reset();
    billStore.reset();
    ledgerStore.reset();
  });

  afterEach(() => {
    cleanup();
    delete process.env.OPENAI_API_KEY;
  });

  it('T20 shows the mic button, the three tabs and no key-like text', () => {
    const { container } = render(<App />);
    expect(screen.getByRole('button', { name: /start mic/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /^bill$/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /^stock$/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /today/i })).toBeInTheDocument();

    const text = container.textContent ?? '';
    expect(text).not.toMatch(/api_key/i);
    expect(text).not.toContain('sk-');
    expect(text.toLowerCase()).not.toContain('secret');
  });

  it('keeps a configured key out of the rendered UI', () => {
    process.env.OPENAI_API_KEY = 'test-secret-123';
    const { container } = render(<App />);
    expect(container.textContent ?? '').not.toContain('test-secret-123');
  });

  it('hides the mic outside the bill tab and starts today sales at zero', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('tab', { name: /^stock$/i }));
    expect(screen.queryByRole('button', { name: /start mic/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /today/i }));
    expect(screen.getByTestId('today-total')).toHaveTextContent('₹0');
  });
});
