'use client';

import React, { useEffect, useState } from 'react';

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);

  useEffect(() => {
    const token = localStorage.getItem('accessToken');
    if (!token) {
      window.location.href = '/login';
    } else {
      setIsAuthenticated(true);
    }
  }, []);

  if (isAuthenticated === null) {
    // Optionally return a loading spinner here while checking auth state
    return <div className="h-screen w-screen flex items-center justify-center">Loading...</div>;
  }

  return <>{children}</>;
}
