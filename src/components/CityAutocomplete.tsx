import { useState, useRef, useEffect } from "react";
import { Input } from "@/components/ui/input";
import { indianCities } from "@/data/seedData";
import { MapPin, X, Check, Plus } from "lucide-react";

interface CityAutocompleteProps {
  value: string;
  onChange: (value: string) => void;
  onAddCity?: (city: string) => void;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
  dropdownClassName?: string;
  align?: "left" | "right";
  disabled?: boolean;
  autoFocus?: boolean;
  showAddButton?: boolean;
}

const CityAutocomplete = ({
  value,
  onChange,
  onAddCity,
  placeholder = "Select city (Bengaluru, Delhi, Hyderabad)...",
  className = "",
  inputClassName = "",
  dropdownClassName = "",
  align = "left",
  disabled = false,
  autoFocus = false,
  showAddButton = false,
}: CityAutocompleteProps) => {
  const [query, setQuery] = useState(value || "");
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const isFocusedRef = useRef(false);

  // Sync query when value prop changes from outside (only when not actively typing)
  useEffect(() => {
    if (!isFocusedRef.current) {
      setQuery(value || "");
    }
  }, [value]);

  // Filter cities based on typed query, strictly excluding any "All Cities" option
  const trimmedQuery = (query || "").trim();
  const availableCities = indianCities.filter(
    (c) => c.toLowerCase() !== "all cities"
  );
  const filteredCities = trimmedQuery === ""
    ? availableCities
    : availableCities.filter((city) =>
        city.toLowerCase().includes(trimmedQuery.toLowerCase())
      );

  const hasExactMatch = availableCities.some(
    (c) => c.toLowerCase() === trimmedQuery.toLowerCase()
  );

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSelect = (cityName: string) => {
    if (!cityName.trim()) return;
    onChange(cityName.trim());
    setQuery("");
    setIsOpen(false);
  };

  const handleAddCity = (e: React.MouseEvent, cityName: string) => {
    e.stopPropagation();
    if (!cityName.trim()) return;
    if (onAddCity) {
      onAddCity(cityName.trim());
    } else {
      const currentList = (value || "").split(",").map(c => c.trim()).filter(Boolean);
      if (!currentList.some(c => c.toLowerCase() === cityName.trim().toLowerCase())) {
        onChange([...currentList, cityName.trim()].join(", "));
      }
    }
    setQuery("");
    setIsOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen) {
      if (e.key === "ArrowDown" || e.key === "Enter") {
        setIsOpen(true);
      }
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev < filteredCities.length - 1 ? prev + 1 : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev > 0 ? prev - 1 : filteredCities.length - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (filteredCities[highlightedIndex]) {
        handleSelect(filteredCities[highlightedIndex]);
      } else if (trimmedQuery) {
        handleSelect(trimmedQuery);
      }
    } else if (e.key === "Escape") {
      setIsOpen(false);
    }
  };

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1">
          <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
          <Input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setIsOpen(true);
              setHighlightedIndex(0);
            }}
            onFocus={() => {
              isFocusedRef.current = true;
              setIsOpen(true);
            }}
            onBlur={() => {
              isFocusedRef.current = false;
            }}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            disabled={disabled}
            autoFocus={autoFocus}
            className={`pl-9 pr-8 text-sm ${inputClassName}`}
          />
          {query && !disabled && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                onChange("");
                inputRef.current?.focus();
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5 rounded-full"
              tabIndex={-1}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {showAddButton && (
          <button
            type="button"
            title="Add Location"
            onClick={() => {
              if (trimmedQuery) {
                const target = filteredCities[0] || trimmedQuery;
                handleSelect(target);
              } else {
                setIsOpen(true);
                inputRef.current?.focus();
              }
            }}
            className="flex items-center justify-center h-10 w-10 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white shadow-xs shrink-0 transition-all font-bold"
          >
            <Plus className="h-4 w-4" />
          </button>
        )}
      </div>

      {isOpen && (
        <div
          className={`absolute top-[calc(100%+4px)] z-[100] max-h-60 overflow-y-auto rounded-xl border border-gray-200 bg-white p-1.5 shadow-2xl text-gray-800 animate-in fade-in-0 zoom-in-95 ${
            align === "right" ? "right-0 left-auto" : "left-0"
          } ${dropdownClassName || "w-full min-w-full sm:min-w-[240px]"}`}
        >
          <div className="px-2.5 py-1 text-[10px] font-bold text-gray-400 uppercase tracking-wider flex items-center justify-between border-b pb-1 mb-1">
            <span>Select City (Click + to add)</span>
            <span>{filteredCities.length} Cities</span>
          </div>

          {trimmedQuery && !hasExactMatch && (
            <div
              onClick={() => handleSelect(trimmedQuery)}
              className="flex items-center justify-between px-3 py-2 text-xs rounded-lg cursor-pointer transition-colors bg-primary/5 hover:bg-primary/15 text-primary font-bold mb-1 border border-primary/20 group"
            >
              <div className="flex items-center gap-2 flex-1">
                <MapPin className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>Use custom: "{trimmedQuery}"</span>
              </div>
              <button
                type="button"
                onClick={(e) => handleAddCity(e, trimmedQuery)}
                title={`Add ${trimmedQuery}`}
                className="h-6 w-6 rounded-md bg-primary text-white hover:bg-primary/80 transition-colors flex items-center justify-center font-bold shrink-0 ml-2"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {filteredCities.length > 0 ? (
            filteredCities.map((city, idx) => {
              const currentList = (value || "").toLowerCase().split(",").map(c => c.trim());
              const isSelected = currentList.includes(city.toLowerCase());
              const isHighlighted = idx === highlightedIndex;
              return (
                <div
                  key={city}
                  onMouseEnter={() => setHighlightedIndex(idx)}
                  onClick={() => handleSelect(city)}
                  className={`flex items-center justify-between px-3 py-2 text-xs sm:text-sm rounded-lg cursor-pointer transition-colors ${
                    isHighlighted ? "bg-accent/20 text-accent-foreground font-semibold" : "hover:bg-gray-100 text-gray-700"
                  } ${isSelected ? "text-primary font-bold bg-primary/10" : ""}`}
                >
                  <div className="flex items-center gap-2 flex-1">
                    <MapPin className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                    <span>{city}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 ml-2">
                    {isSelected && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
                    <button
                      type="button"
                      onClick={(e) => handleAddCity(e, city)}
                      title={`Add ${city} to selection`}
                      className="h-6 w-6 rounded-md bg-gray-100 hover:bg-primary hover:text-white text-gray-700 transition-colors flex items-center justify-center font-bold"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="p-3 text-center text-xs text-muted-foreground">
              No matching preset cities. Click above to use "{trimmedQuery}".
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default CityAutocomplete;
