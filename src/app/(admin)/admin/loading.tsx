// Hiện ngay khi bấm tab trong lúc trang đích chưa sẵn sàng (route động, hoặc lần biên dịch đầu ở dev),
// để giao diện không đứng yên ở trang cũ.
export default function AdminLoading() {
  return (
    <div className="w-full animate-pulse" aria-busy="true">
      <div className="h-7 w-56 rounded-lg bg-slate-200 dark:bg-slate-800" />
      <div className="mt-3 h-4 w-80 max-w-full rounded bg-slate-200 dark:bg-slate-800" />
      <div className="mt-8 h-64 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70" />
    </div>
  );
}
