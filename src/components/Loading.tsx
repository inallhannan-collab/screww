import React from 'react';
import loadingVideo from '../integrations/supabase/0411 (1).mp4';

interface LoadingProps {
  message?: string;
  className?: string;
}

const Loading = ({ message = "Loading...", className = "" }: LoadingProps) => {
  return (
    <div className={`flex flex-col items-center justify-center py-12 text-center ${className}`}>
      <div className="relative w-40 h-40 mb-6 overflow-hidden rounded-full shadow-lg border-4 border-primary/10">
        <video 
          autoPlay 
          loop 
          muted 
          playsInline
          className="w-full h-full object-cover scale-110"
        >
          <source src={loadingVideo} type="video/mp4" />
        </video>
        <div className="absolute inset-0 bg-primary/5 mix-blend-overlay"></div>
      </div>
      <p className="text-muted-foreground font-medium animate-pulse tracking-wide">{message}</p>
    </div>
  );
};

export default Loading;
