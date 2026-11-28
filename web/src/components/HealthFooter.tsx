import { CheckCircle2, AlertCircle } from 'lucide-react';
import type { SourceHealth } from '../types/brief';

interface HealthFooterProps {
  sourceHealth: SourceHealth[];
  analysisMode: string;
}

export function HealthFooter({ sourceHealth, analysisMode }: HealthFooterProps) {
  const okCount = sourceHealth.filter((s) => s.status === 'ok').length;
  const errSources = sourceHealth.filter((s) => s.status === 'error');

  return (
    <footer
      className="mt-8 rounded-xl border p-4 text-xs"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
        color: 'var(--text-secondary)',
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 font-medium">
          {errSources.length === 0 ? (
            <CheckCircle2 className="h-4 w-4" style={{ color: 'var(--accent-personal)' }} aria-hidden="true" />
          ) : (
            <AlertCircle className="h-4 w-4" style={{ color: 'var(--accent-cn)' }} aria-hidden="true" />
          )}
          <span className="tabular-nums">
            信源健康：{okCount}/{sourceHealth.length} 正常
          </span>
        </div>
        <span style={{ color: 'var(--text-muted)' }}>
          引擎：{analysisMode === 'gemini-free-tier' ? 'Gemini 免费层分析' : '规则双视角引擎 + Antigravity 专刊'}
        </span>
      </div>

      {errSources.length > 0 && (
        <p className="mt-2" style={{ color: 'var(--accent-cn)' }}>
          部分源本次抓取失败（已隔离降级）：{errSources.map((s) => s.source_name).join('、')}
        </p>
      )}

      <p className="mt-2.5 border-t pt-2.5 text-[11px]" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
        MacroBrief 仅聚合公开官方研究页面与个人主动导入资料，用于个人宏观趋势研习，不构成任何证券买卖或投资建议。
      </p>
    </footer>
  );
}
