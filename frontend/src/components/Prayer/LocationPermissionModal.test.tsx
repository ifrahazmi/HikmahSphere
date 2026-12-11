import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import LocationPermissionModal from './LocationPermissionModal';

describe('LocationPermissionModal', () => {
  it('renders nothing when closed', () => {
    render(
      <LocationPermissionModal
        isOpen={false}
        onAllow={jest.fn()}
        onDeny={jest.fn()}
      />
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('renders Allow Location and Deny buttons when open and invokes handlers', () => {
    const onAllow = jest.fn();
    const onDeny = jest.fn();
    const onSearchCity = jest.fn();

    render(
      <LocationPermissionModal
        isOpen={true}
        onAllow={onAllow}
        onDeny={onDeny}
        onSearchCity={onSearchCity}
      />
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Allow Location Access')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^allow location$/i }));
    expect(onAllow).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /^deny$/i }));
    expect(onDeny).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /search city/i }));
    expect(onSearchCity).toHaveBeenCalledTimes(1);
  });

  it('shows browser unblock guidance when isBlockedByBrowser is true', () => {
    render(
      <LocationPermissionModal
        isOpen={true}
        isBlockedByBrowser={true}
        errorMessage="Permission denied by browser."
        onAllow={jest.fn()}
        onDeny={jest.fn()}
      />
    );

    expect(screen.getByText('Allow Location in Browser')).toBeInTheDocument();
    expect(screen.getByText(/previously denied in your browser/i)).toBeInTheDocument();
    expect(screen.getByText('Permission denied by browser.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /allow location \/ try again/i })).toBeInTheDocument();
  });
});

