import { HelpCircle, ChevronDown, CheckCircle2, ShieldCheck, MessageSquare, DollarSign } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

interface FaqSectionProps {
  className?: string;
  category?: "general" | "homeowners" | "contractors";
}

const faqs = [
  {
    id: "item-1",
    question: "How does SCREWW verify contractors and professionals?",
    answer: "Every professional on SCREWW goes through a verification process that includes Government ID / Aadhar check, business details review, and past project portfolio validation. Once approved, they receive a Verified badge that homeowners can trust.",
    icon: ShieldCheck,
  },
  {
    id: "item-2",
    question: "Is it completely free for homeowners to search and request quotes?",
    answer: "Yes, 100% free! Homeowners can browse verified contractor profiles, use instant estimate calculators, post projects to the job board, and request personalized consultations without any hidden fees.",
    icon: DollarSign,
  },
  {
    id: "item-3",
    question: "How do I request a quote or contact a professional?",
    answer: "You can click 'Get Quote / Brief' on any professional's profile or card to submit your project requirements, timeline, and estimated budget. The contractor will directly receive your brief and respond with customized estimates and consultation scheduling.",
    icon: MessageSquare,
  },
  {
    id: "item-4",
    question: "What trades and professionals can I find on SCREWW?",
    answer: "You can find General Contractors, House Builders, Interior Designers & Decorators, Project Planners & Architects, Masons, Electricians, Plumbers, Carpenters, Painters, and Tile Specialists across all major Indian cities and states.",
    icon: CheckCircle2,
  },
  {
    id: "item-5",
    question: "How can contractors and designers get listed on SCREWW?",
    answer: "Simply sign up as a Contractor / Pro, complete the 4-step onboarding wizard with your trade, service areas, past project photos, and verification documents. Once reviewed, your profile becomes visible to thousands of homeowners seeking construction services.",
    icon: HelpCircle,
  },
  {
    id: "item-6",
    question: "Can I manage milestones and active projects on SCREWW?",
    answer: "Yes! The platform includes interactive status tracking, milestone management, and verified client review features so you can track progress from foundation to finish seamlessly.",
    icon: CheckCircle2,
  },
];

export const FaqSection = ({ className = "" }: FaqSectionProps) => {
  return (
    <section className={`py-16 ${className}`}>
      <div className="container max-w-4xl mx-auto px-4">
        <div className="text-center mb-12 space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold uppercase tracking-wider">
            <HelpCircle className="h-3.5 w-3.5" /> Frequently Asked Questions
          </div>
          <h2 className="font-display text-3xl md:text-4xl font-black tracking-tight text-foreground">
            Got Questions? <span className="text-primary">We've Got Answers.</span>
          </h2>
          <p className="text-muted-foreground text-sm md:text-base max-w-xl mx-auto">
            Everything you need to know about finding verified construction professionals, posting projects, and working on SCREWW.
          </p>
        </div>

        <div className="bg-card border border-border/80 rounded-2xl p-6 md:p-8 shadow-sm">
          <Accordion type="single" collapsible className="w-full space-y-4">
            {faqs.map((faq) => {
              const Icon = faq.icon;
              return (
                <AccordionItem
                  key={faq.id}
                  value={faq.id}
                  className="border border-border/60 rounded-xl px-5 py-1 bg-muted/20 data-[state=open]:bg-primary/5 data-[state=open]:border-primary/30 transition-all"
                >
                  <AccordionTrigger className="text-left font-display font-bold text-base md:text-lg hover:no-underline py-4 text-foreground gap-3">
                    <span className="flex items-center gap-3">
                      <span className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                        <Icon className="h-4 w-4" />
                      </span>
                      <span>{faq.question}</span>
                    </span>
                  </AccordionTrigger>
                  <AccordionContent className="text-muted-foreground text-sm leading-relaxed pl-11 pb-4 pt-1">
                    {faq.answer}
                  </AccordionContent>
                </AccordionItem>
              );
            })}
          </Accordion>
        </div>
      </div>
    </section>
  );
};

export default FaqSection;
