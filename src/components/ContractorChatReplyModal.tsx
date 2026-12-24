import { Dialog, DialogContent, DialogSrOnly } from "@/components/ui/dialog";
import ConversationBox from "@/components/ConversationBox";

export interface ContractorInquiry {
  jobId: string;
  projectTitle: string;
  projectCity?: string;
  tradeNeeded?: string;
  lastMessage?: string;
  lastMessageAt?: string;
  senderName?: string;
  isAnonymous?: boolean;
  contractorId?: string;
  homeownerId?: string | null;
}

interface ContractorChatReplyModalProps {
  isOpen: boolean;
  onClose: () => void;
  inquiry: ContractorInquiry | null;
}

export default function ContractorChatReplyModal({
  isOpen,
  onClose,
  inquiry,
}: ContractorChatReplyModalProps) {
  if (!inquiry) return null;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl h-[85vh] p-0 rounded-2xl bg-white border border-gray-200 shadow-2xl overflow-hidden">
        <DialogSrOnly title="Conversation with the homeowner" description="Messages about this project." />
        <ConversationBox
          projectId={inquiry.jobId}
          projectTitle={inquiry.projectTitle}
          projectCity={inquiry.projectCity}
          tradeNeeded={inquiry.tradeNeeded}
          contractorId={inquiry.contractorId || ""}
          contractorName="Contractor"
          homeownerId={inquiry.homeownerId}
          homeownerName={inquiry.senderName}
          isViewerContractor={true}
          initialIsAnonymous={Boolean(inquiry.isAnonymous)}
          height="100%"
          onClose={onClose}
          keepOpenNotice={true}
        />
      </DialogContent>
    </Dialog>
  );
}
