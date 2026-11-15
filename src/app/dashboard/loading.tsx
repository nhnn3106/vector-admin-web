// Hiện ngay khi bấm tab trong lúc trang đích chưa sẵn sàng, để giao diện không đứng yên ở trang cũ.
export default function DashboardLoading() {
  return (
    <div className="flex-1 animate-pulse px-4 pt-20 sm:px-6 lg:px-10" aria-busy="true">
      <div className="h-7 w-56 rounded-lg bg-slate-200" />
      <div className="mt-3 h-4 w-80 max-w-full rounded bg-slate-200" />
      <div className="mt-8 h-64 rounded-2xl bg-slate-200/70" />
    </div>
  );
}
