import React from 'react';
import { Loader2 } from 'lucide-react';

interface LoadingProps {
  message?: string;
  className?: string;
}

const Loading = ({ message = "Loading...", className = "" }: LoadingProps) => {
  return (
    <div className={`flex flex-col items-center justify-center py-12 text-center ${className}`}>
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 mb-4 shadow-sm border border-primary/20">
        <Loader2 className="h-8 w-8 text-primary animate-spin" />
      </div>
      <p className="text-muted-foreground font-medium animate-pulse tracking-wide text-sm">Loading...</p>
    </div>
  );
};

export default Loading;
