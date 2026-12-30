import { LogoMark } from './Logo';

export function SplashScreen() {
  return (
    <div className="flex h-full min-h-screen items-center justify-center">
      <div className="flex flex-col items-center gap-4">
        <LogoMark className="size-10 animate-pulse" />
        <div className="h-[3px] w-24 overflow-hidden bg-border">
          <div className="h-full w-1/3 animate-[splash_1s_ease-in-out_infinite] bg-foreground" />
        </div>
      </div>
      <style>{`@keyframes splash { 0% { transform: translateX(-100%) } 100% { transform: translateX(300%) } }`}</style>
    </div>
  );
}
