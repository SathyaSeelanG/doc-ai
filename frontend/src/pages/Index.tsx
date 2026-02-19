import {
  ResizablePanelGroup,
  ResizablePanel,
  ResizableHandle,
} from '@/components/ui/resizable';
import { DocumentEditor } from '@/components/editor/DocumentEditor';
import { AISidebar } from '@/components/editor/AISidebar';
import { FileText } from 'lucide-react';
import { useDocumentStore } from '@/stores/documentStore';

const Index = () => {
  const title = useDocumentStore((s) => s.title);

  return (
    <div className="flex flex-col h-screen">
      {/* Top bar */}
      <header className="h-11 flex items-center px-4 border-b bg-card gap-2 shrink-0">
        <FileText className="h-4 w-4 text-primary" />
        <span className="text-sm font-semibold font-[Space_Grotesk] tracking-tight">
          DocuMate AI
        </span>
        <span className="text-xs text-muted-foreground mx-2">|</span>
        <span className="text-sm text-muted-foreground truncate">{title}</span>
      </header>

      {/* Split layout */}
      <ResizablePanelGroup direction="horizontal" className="flex-1">
        <ResizablePanel defaultSize={65} minSize={40}>
          <DocumentEditor />
        </ResizablePanel>
        <ResizableHandle withHandle />
        <ResizablePanel defaultSize={35} minSize={25}>
          <AISidebar />
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  );
};

export default Index;
