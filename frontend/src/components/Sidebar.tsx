import React, { useState } from 'react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import { Menu, Home, FileText, Settings, Sparkles, FolderOpen, History, ChevronLeft, ChevronRight, Plus, Search, User, X } from 'lucide-react';

interface SidebarItem {
  title: string;
  icon: React.ReactNode;
  href?: string;
  onClick?: () => void;
}

interface SidebarProps extends React.HTMLAttributes<HTMLDivElement> {
  items?: SidebarItem[];
  header?: React.ReactNode | (({ compact }: { compact?: boolean }) => React.ReactNode);
  footer?: React.ReactNode | (({ compact }: { compact?: boolean }) => React.ReactNode);
  children?: React.ReactNode;
}

export function Sidebar({
  className,
  items = [],
  header,
  footer,
  children
}: SidebarProps) {
  const [isOpen, setIsOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);

  const renderHeader = (compact: boolean) => {
    if (!header) return null;
    if (typeof header === 'function') {
      return (header as Function)({ compact });
    }
    return header;
  };

  const renderFooter = (compact: boolean) => {
    if (!footer) return null;
    if (typeof footer === 'function') {
      return (footer as Function)({ compact });
    }
    return footer;
  };

  return (
    <>
      {/* Mobile sidebar */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
          >
            <Menu className="h-5 w-5" />
          </Button>
        </SheetTrigger>
        <SheetContent side="left" className="w-64 p-0">
          <div className="flex flex-col h-full">
            <div className="flex items-center justify-between p-4 border-b">
              {header && (
                <div className="flex-1">
                  {renderHeader(false)}
                </div>
              )}
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setMobileOpen(false)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <ScrollArea className="flex-1 py-2 px-1">
              <div className="space-y-1">
                {items.map((item, index) => (
                  <Button
                    key={index}
                    variant="ghost"
                    className="w-full justify-start px-3 py-2"
                    onClick={() => {
                      if (item.onClick) item.onClick();
                      setMobileOpen(false); // Close mobile sidebar after click
                    }}
                  >
                    <span className="mr-3">{item.icon}</span>
                    <span>{item.title}</span>
                  </Button>
                ))}
              </div>

              {children && (
                <div className="mt-4 px-1">
                  {children}
                </div>
              )}
            </ScrollArea>
            {footer && (
              <div className="border-t p-3">
                {renderFooter(false)}
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>

      {/* Desktop sidebar */}
      <div
        className={cn(
          'hidden md:flex flex-col border-r sidebar-glass transition-all duration-300 relative z-50',
          isOpen ? 'w-64' : 'w-[70px]',
          className
        )}
      >
        <div className="flex h-full flex-col">
          {header && (
            <div className="flex items-center justify-between p-4 border-b h-[65px]">
              <div className={cn("transition-opacity duration-200", !isOpen && 'opacity-0 pointer-events-none absolute')}>
                {renderHeader(!isOpen)}
              </div>
              <Button
                variant="ghost"
                size="icon"
                className={cn("h-8 w-8 transition-all", !isOpen ? "mx-auto" : "ml-auto")}
                onClick={() => setIsOpen(!isOpen)}
              >
                {isOpen ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
              </Button>
            </div>
          )}

          <ScrollArea className="flex-1 py-4 px-3">
            <div className="space-y-1">
              {items.map((item, index) => (
                <Button
                  key={index}
                  variant="ghost"
                  className={cn(
                    "w-full justify-start gap-3 h-10 px-3 transition-all",
                    !isOpen ? "justify-center px-0" : "hover:translate-x-1 hover:bg-purple-50 hover:text-purple-600"
                  )}
                  onClick={() => {
                    if (item.onClick) item.onClick();
                  }}
                >
                  <span className={cn("transition-colors", !isOpen ? "scale-110" : "")}>{item.icon}</span>
                  {isOpen && <span className="font-medium text-sm truncate">{item.title}</span>}
                </Button>
              ))}
            </div>

            {children && (
              <div className="mt-6 px-1">
                {children}
              </div>
            )}
          </ScrollArea>

          {footer && (
            <div className="border-t p-4 mt-auto">
              {renderFooter(!isOpen)}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

// Default sidebar items for the homepage
export const defaultSidebarItems: SidebarItem[] = [
  {
    title: 'New Document',
    icon: <Plus className="h-4 w-4" />,
    href: '/',
  },
  {
    title: 'Dashboard',
    icon: <Home className="h-4 w-4" />,
    href: '/',
  },
  {
    title: 'Documents',
    icon: <FileText className="h-4 w-4" />,
    href: '/',
  },
  {
    title: 'Templates',
    icon: <FolderOpen className="h-4 w-4" />,
    href: '/',
  },
  {
    title: 'Recent',
    icon: <History className="h-4 w-4" />,
    href: '/',
  },
  {
    title: 'AI Assistant',
    icon: <Sparkles className="h-4 w-4" />,
    href: '/',
  },
  {
    title: 'Search',
    icon: <Search className="h-4 w-4" />,
    href: '/',
  },
];