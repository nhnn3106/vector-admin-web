'use client';

import Image from "next/image";
import { useEffect } from "react";
import { useSelector } from "react-redux";
import { RootState } from "@/store/store";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function Home() {
  const { isAuthenticated } = useSelector((state: RootState) => state.auth);
  const router = useRouter();

  // Temporarily bypass authentication check
  // useEffect(() => {
  //   if (isAuthenticated) {
  //     router.push('/dashboard');
  //   }
  // }, [isAuthenticated, router]);

  return (
    <div className="min-h-screen flex flex-col bg-background relative overflow-hidden">
      {/* Navbar */}
      <nav className="fixed top-4 left-1/2 -translate-x-1/2 w-[calc(100%-2rem)] max-w-[1200px] px-8 py-4 flex justify-between items-center z-50 bg-surface/70 backdrop-blur-md border border-border/50 rounded-2xl shadow-sm">
        <div className="font-bold text-xl flex items-center gap-2 text-foreground">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-secondary flex items-center justify-center text-white font-black">
            V
          </div>
          <span>Vector Admin</span>
        </div>
        <div className="flex gap-6 items-center">
          <a href="#" className="text-sm font-medium text-foreground hover:text-primary transition-colors">Features</a>
          <a href="#" className="text-sm font-medium text-foreground hover:text-primary transition-colors">Pricing</a>
          <Link href="/admin" className="text-sm font-medium text-foreground hover:text-primary transition-colors">Admin UI</Link>
          <a href="/dashboard" className="px-5 py-2 bg-primary text-white text-sm font-medium rounded-full shadow-md hover:-translate-y-0.5 hover:shadow-lg transition-all">Vào Dashboard</a>
        </div>
      </nav>

      {/* Hero Section */}
      <main className="flex-1 flex flex-col items-center justify-center pt-32 pb-16 px-8 text-center relative z-10">
        
        {/* Background Decorative Blobs */}
        <div className="absolute top-[20%] left-[20%] w-[400px] h-[400px] bg-primary rounded-full mix-blend-multiply filter blur-[120px] opacity-15 -z-10 animate-[fadeIn_2s_ease-in-out]" />
        <div className="absolute bottom-[10%] right-[15%] w-[500px] h-[500px] bg-secondary rounded-full mix-blend-multiply filter blur-[150px] opacity-15 -z-10 animate-[fadeIn_2s_ease-in-out_0.5s]" />

        <div className="w-full max-w-[800px] mx-auto flex flex-col items-center">
          <div className="inline-block px-4 py-1 bg-surface/50 backdrop-blur-sm border border-border rounded-full mb-6 text-sm font-medium text-foreground-muted animate-[fadeIn_0.8s_forwards]">
            🚀 Vector Admin Web v2.0 is live
          </div>
          
          <h1 className="text-[clamp(2.5rem,5vw,4.5rem)] font-bold text-foreground leading-[1.1] tracking-tight mb-6 animate-[fadeIn_0.8s_forwards] opacity-0" style={{ animationDelay: '100ms' }}>
            Next-Generation <br />
            <span className="text-gradient">Admin Dashboard</span>
          </h1>
          
          <p className="text-lg text-foreground-muted mb-10 max-w-[600px] mx-auto animate-[fadeIn_0.8s_forwards] opacity-0" style={{ animationDelay: '200ms' }}>
            Build beautiful, high-performance administrative interfaces with our modern React-based platform. Powered by Next.js and premium UI components.
          </p>
          
          <div className="flex gap-4 justify-center flex-wrap animate-[fadeIn_0.8s_forwards] opacity-0" style={{ animationDelay: '300ms' }}>
            <button onClick={() => router.push('/dashboard')} className="px-8 py-3.5 bg-primary text-white text-[1.05rem] font-semibold rounded-xl shadow-md hover:-translate-y-0.5 hover:shadow-lg transition-all border-none cursor-pointer">
              Vào Dashboard
            </button>
            <button onClick={() => router.push('/register-business')} className="px-8 py-3.5 bg-surface text-foreground text-[1.05rem] font-semibold rounded-xl border border-border shadow-sm hover:bg-gray-50 hover:-translate-y-0.5 transition-all cursor-pointer">
              Đăng ký Doanh nghiệp
            </button>
            <button onClick={() => router.push('/admin')} className="px-8 py-3.5 bg-secondary text-white text-[1.05rem] font-semibold rounded-xl border border-border shadow-sm hover:-translate-y-0.5 transition-all cursor-pointer">
              Vào Admin UI
            </button>
          </div>
        </div>

        {/* Dashboard Preview Mockup */}
        <div className="w-full max-w-[1200px] mx-auto mt-20 animate-[fadeIn_0.8s_forwards] opacity-0" style={{ animationDelay: '400ms' }}>
          <div className="p-4 rounded-[24px] bg-surface/40 backdrop-blur-lg border border-border shadow-2xl">
            <div className="w-full aspect-[16/9] bg-surface rounded-2xl border border-border/50 flex flex-col overflow-hidden shadow-inner">
              
              {/* Fake Dashboard Header */}
              <div className="h-[60px] border-b border-border/50 flex items-center px-6 gap-4 bg-gray-50/50">
                <div className="w-[200px] h-6 bg-gray-200 rounded animate-pulse"></div>
                <div className="flex-1"></div>
                <div className="w-8 h-8 bg-gray-200 rounded-full animate-pulse"></div>
              </div>
              
              {/* Fake Dashboard Body */}
              <div className="flex-1 flex p-6 gap-6 bg-gray-50/30">
                <div className="w-[240px] flex flex-col gap-3">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <div key={i} className={`h-9 bg-gray-200 rounded-lg animate-pulse ${i !== 1 ? 'opacity-50' : ''}`}></div>
                  ))}
                </div>
                <div className="flex-1 flex flex-col gap-6">
                  <div className="flex gap-6">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="flex-1 h-[120px] bg-white border border-border/50 rounded-xl shadow-sm animate-pulse flex flex-col p-4 justify-between">
                         <div className="w-1/2 h-4 bg-gray-100 rounded"></div>
                         <div className="w-3/4 h-8 bg-gray-200 rounded mt-2"></div>
                      </div>
                    ))}
                  </div>
                  <div className="flex-1 bg-white border border-border/50 rounded-xl shadow-sm animate-pulse p-4">
                     <div className="w-1/3 h-5 bg-gray-200 rounded mb-4"></div>
                     <div className="w-full h-[1px] bg-gray-100 mb-4"></div>
                     <div className="w-full h-8 bg-gray-100 rounded mb-2"></div>
                     <div className="w-full h-8 bg-gray-100 rounded mb-2"></div>
                     <div className="w-full h-8 bg-gray-100 rounded"></div>
                  </div>
                </div>
              </div>

            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="py-12 px-8 border-t border-border/50 text-center text-sm text-muted relative z-10 bg-background">
        <p>© 2026 Vector Admin Web. All rights reserved.</p>
      </footer>
    </div>
  );
}
