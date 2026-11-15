"use client";

import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { RootState } from "@/store/store";
import { useRouter } from "next/navigation";
import { useGetMeQuery } from "@/features/auth/api/authApi";
import { tr } from '@/i18n/runtime';

export default function Home() {
  const { isAuthenticated } = useSelector((state: RootState) => state.auth);
  const router = useRouter();

  const [isInitializing, setIsInitializing] = useState(true);

  const { data: userProfileData, isError } = useGetMeQuery(undefined, {
    skip: !isAuthenticated,
  });

  useEffect(() => {
    // Wait briefly for StoreProvider to restore auth from localStorage
    const timer = setTimeout(() => {
      setIsInitializing(false);
    }, 100);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (isInitializing) return;

    if (!isAuthenticated) {
      router.push("/login");
      return;
    }

    if (userProfileData?.data) {
      const roles = userProfileData.data.roles || [];
      if (roles.includes("SUPER_ADMIN")) {
        router.push("/admin");
      } else {
        router.push("/dashboard");
      }
    } else if (isError) {
      router.push("/login");
    }
  }, [isAuthenticated, userProfileData, isError, isInitializing, router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-4">
        <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
        <p className="text-foreground-muted font-medium text-sm">
          {tr('common.redirecting')}
        </p>
      </div>
    </div>
  );
}
