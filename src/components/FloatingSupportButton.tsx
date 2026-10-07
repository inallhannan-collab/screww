import React, { useState } from "react";
import { Headphones } from "lucide-react";
import SupportModal from "./SupportModal";

export const FloatingSupportButton: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <div className="fixed bottom-5 right-5 z-40 print:hidden animate-in fade-in slide-in-from-bottom-4 duration-300">
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="group flex items-center gap-2 bg-black hover:bg-neutral-800 text-white px-3.5 py-2.5 sm:px-4 sm:py-3 rounded-full shadow-xl hover:shadow-2xl transition-all duration-200 transform hover:-translate-y-0.5 border border-neutral-700 cursor-pointer"
          title="Contact Support & Help"
          aria-label="Contact Support & Help"
        >
          <div className="relative flex items-center justify-center">
            <Headphones className="h-4 w-4 sm:h-5 sm:w-5 text-white group-hover:scale-110 transition-transform" />
            <span className="absolute -top-1 -right-1 flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
          </div>
          <span className="text-xs font-bold tracking-wide hidden sm:inline-block">
            Support & Help
          </span>
        </button>
      </div>

      <SupportModal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        defaultCategory="General Inquiry"
      />
    </>
  );
};

export default FloatingSupportButton;
