import { ToastMessage } from '../game/types';
import { IconAlert, IconBolt, IconCheck, IconClose, IconOmega, IconStar } from './Icons';

export interface ToastStackProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

function renderToneIcon(tone: ToastMessage['tone']) {
  switch (tone) {
    case 'green':
      return <IconCheck size={16} />;
    case 'crimson':
      return <IconAlert size={16} />;
    case 'amber':
      return <IconStar size={16} />;
    case 'omega':
      return <IconOmega size={16} />;
    default:
      return <IconBolt size={16} />;
  }
}

export function ToastStack({ toasts, onDismiss }: ToastStackProps) {
  if (toasts.length === 0) return null;

  return (
    <div className="nb-toast-stack" aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => (
        <div key={toast.id} role="status" className={`nb-toast nb-toast-${toast.tone}`}>
          <div className="nb-toast-content">
            <span className="nb-toast-icon" aria-hidden="true">
              {renderToneIcon(toast.tone)}
            </span>
            <div>
              <div className="nb-toast-title">{toast.title}</div>
              <div className="nb-toast-sub">{toast.subtitle}</div>
            </div>
          </div>
          <button
            type="button"
            className="nb-btn nb-btn-sm nb-btn-ghost"
            onClick={() => onDismiss(toast.id)}
            aria-label={`${toast.title} 알림 닫기`}
          >
            <IconClose size={13} />
          </button>
        </div>
      ))}
    </div>
  );
}
