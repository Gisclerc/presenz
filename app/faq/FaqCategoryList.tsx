"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";

export interface FaqCategory {
  id: string;
  title: string;
  eyebrow: string;
  items: Array<{
    q: string;
    a: string;
  }>;
}

interface FaqCategoryListProps {
  categories: FaqCategory[];
}

export function FaqCategoryList({ categories }: FaqCategoryListProps) {
  const [openKey, setOpenKey] = useState<string | null>(
    categories[0]?.items[0] ? `${categories[0].id}-0` : null
  );

  return (
    <div className="space-y-12">
      {/* Category quick jump pills */}
      <nav aria-label="FAQ categories" className="flex flex-wrap justify-center gap-2">
        {categories.map((cat) => (
          <a
            key={cat.id}
            href={`#${cat.id}`}
            className="px-4 py-2 rounded-full bg-chamber/70 border border-edge/15 hover:border-signal/50 text-edge hover:text-clean text-xs font-semibold transition-colors"
          >
            {cat.title}
          </a>
        ))}
      </nav>

      {/* Categorized accordions */}
      <div className="space-y-14">
        {categories.map((category) => (
          <section
            key={category.id}
            id={category.id}
            className="scroll-mt-28"
          >
            <div className="mb-5">
              <p className="text-xs font-semibold text-signal uppercase tracking-widest mb-1">
                {category.eyebrow}
              </p>
              <h2 className="text-2xl sm:text-3xl font-black text-clean">
                {category.title}
              </h2>
            </div>

            <div className="space-y-3">
              {category.items.map((item, idx) => {
                const key = `${category.id}-${idx}`;
                const isOpen = openKey === key;
                const buttonId = `faq-btn-${key}`;
                const panelId = `faq-panel-${key}`;
                return (
                  <div
                    key={key}
                    className={`rounded-2xl border transition-colors ${
                      isOpen
                        ? "bg-chamber/85 border-signal/35"
                        : "bg-chamber/40 border-edge/10 hover:border-edge/20"
                    }`}
                  >
                    <h3>
                      <button
                        id={buttonId}
                        type="button"
                        aria-expanded={isOpen}
                        aria-controls={panelId}
                        onClick={() => setOpenKey(isOpen ? null : key)}
                        className="w-full flex items-center justify-between gap-4 px-5 sm:px-6 py-5 text-left"
                      >
                        <span className="text-clean font-semibold text-base">
                          {item.q}
                        </span>
                        <ChevronDown
                          size={18}
                          aria-hidden="true"
                          className={`text-edge/70 shrink-0 transition-transform duration-200 ${
                            isOpen ? "rotate-180 text-signal" : ""
                          }`}
                        />
                      </button>
                    </h3>
                    {isOpen && (
                      <div
                        id={panelId}
                        role="region"
                        aria-labelledby={buttonId}
                        className="px-5 sm:px-6 pb-5 pt-0 text-edge text-sm leading-relaxed"
                      >
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
