import { BookOpenText, Building2, Cpu, Landmark, Scale } from 'lucide-react';
import type { ActiveTab } from '../types/brief';

interface BottomNavProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
}

const ITEMS: { id: ActiveTab; label: string; Icon: typeof Scale }[] = [
  { id: 'dual', label: '双视角', Icon: Scale },
  { id: 'wall_street', label: '华尔街', Icon: Building2 },
  { id: 'china_official', label: '央视权威', Icon: Landmark },
  { id: 'smart_mining', label: '智能矿山', Icon: Cpu },
  { id: 'specials', label: '深度专刊', Icon: BookOpenText },
];

export function BottomNav({ activeTab, onTabChange }: BottomNavProps) {
  return (
    <nav
      aria-label="移动端底部导航"
      className="fixed inset-x-0 bottom-0 z-30 border-t shadow-[0_-2px_10px_rgba(0,0,0,0.06)] md:hidden"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
      }}
    >
      <div className="mx-auto grid max-w-lg grid-cols-5">
        {ITEMS.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onTabChange(id)}
              aria-current={active ? 'page' : undefined}
              className="flex min-h-[54px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium"
              style={{
                color: active
                  ? id === 'china_official'
                    ? 'var(--accent-cn)'
                    : id === 'smart_mining'
                      ? 'var(--accent-mining)'
                      : 'var(--accent-ws)'
                  : 'var(--text-muted)',
              }}
            >
              <Icon className="h-5 w-5" strokeWidth={active ? 2.2 : 1.75} />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
