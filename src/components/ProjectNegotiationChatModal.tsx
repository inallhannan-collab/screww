import { Dialog, DialogContent, DialogSrOnly } from "@/components/ui/dialog";
import ConversationBox from "@/components/ConversationBox";
import type { InterestedContractor } from "@/components/ContractorResponsesModal";
import { useAuth } from "@/hooks/useAuth";

interface ProjectNegotiationChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: {
    id: string;
    title: string;
    city?: string;
    budget_range?: string;
    description?: string;
    trade_needed?: string;
  };
  contractor: InterestedContractor | null;
  isAccepted: boolean;
  onAccept: (contractor: InterestedContractor) => Promise<void> | void;
  onOpenFormalBrief?: (contractor: InterestedContractor) => void;
}

export default function ProjectNegotiationChatModal({
  isOpen,
  onClose,
  project,
  contractor,
  isAccepted,
  onAccept,
}: ProjectNegotiationChatModalProps) {
  const { user } = useAuth();

  if (!contractor || !project) return null;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl h-[88vh] p-0 rounded-2xl bg-white border border-gray-200 shadow-2xl overflow-hidden">
        <DialogSrOnly title="Project conversation" description="Messages with the other party about this project." />
        <ConversationBox
          projectId={project.id}
          projectTitle={project.title}
          projectCity={project.city}
          tradeNeeded={project.trade_needed || contractor.category}
          contractorId={contractor.contractorId}
          contractorName={contractor.name}
          contractorAvatar={contractor.avatarUrl}
          contractorPhone={contractor.phone}
          contractorVerified={contractor.isVerified}
          homeownerId={user?.id}
          homeownerName={
            user?.user_metadata?.full_name ||
            user?.email?.split("@")[0] ||
            "Homeowner"
          }
          isViewerContractor={false}
          initialIsAnonymous={true}
          isAccepted={isAccepted}
          onAccept={() => onAccept(contractor)}
          height="100%"
          onClose={onClose}
          keepOpenNotice={true}
        />
      </DialogContent>
    </Dialog>
  );
}
