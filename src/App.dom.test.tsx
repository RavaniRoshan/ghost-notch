import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { App } from './App';

describe('App shell', () => {
  it('opens on the workbench and shows the licence link', () => {
    render(<App />);
    expect(screen.getByTestId('screen').getAttribute('data-screen')).toBe('workbench');
    expect(screen.getByTestId('licence-link').textContent).toBe('MIT License');
  });
});
