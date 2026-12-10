import { ReactNode, SVGProps } from 'react';
import { SkillIconId } from '../game/types';

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'children'> {
  size?: number;
}

function SvgBase({ size = 16, className = '', children, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      className={className ? `nb-svg-icon ${className}` : 'nb-svg-icon'}
      {...rest}
    >
      {children}
    </svg>
  );
}

/* ==================== UI & HUD Named Icons ==================== */

export function IconBit(props: IconProps) {
  return (
    <SvgBase {...props}>
      <polygon points="12,3 20,12 12,21 4,12" />
      <rect x="10" y="10" width="4" height="4" fill="currentColor" stroke="none" />
    </SvgBase>
  );
}

export function IconCore(props: IconProps) {
  return (
    <SvgBase {...props}>
      <polygon points="12,2 20,7 20,17 12,22 4,17 4,7" />
      <polygon points="12,7 16,9.5 16,14.5 12,17 8,14.5 8,9.5" />
    </SvgBase>
  );
}

export function IconQuantum(props: IconProps) {
  return (
    <SvgBase {...props}>
      <polygon points="12,2 19,9 12,22 5,9" />
      <polyline points="5,9 12,13 19,9" />
      <line x1="12" y1="2" x2="12" y2="22" />
    </SvgBase>
  );
}

export function IconOmega(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M5 19h5v-2.2a6.5 6.5 0 1 1 4 0V19h5" />
      <line x1="4" y1="21" x2="10" y2="21" />
      <line x1="14" y1="21" x2="20" y2="21" />
    </SvgBase>
  );
}

export function IconAuto(props: IconProps) {
  return (
    <SvgBase {...props}>
      <rect x="5" y="7" width="14" height="11" />
      <line x1="12" y1="3" x2="12" y2="7" />
      <circle cx="12" cy="3" r="1" fill="currentColor" />
      <rect x="8" y="10.5" width="2.5" height="2.5" fill="currentColor" stroke="none" />
      <rect x="13.5" y="10.5" width="2.5" height="2.5" fill="currentColor" stroke="none" />
      <line x1="9" y1="15" x2="15" y2="15" />
      <line x1="3" y1="11" x2="5" y2="11" />
      <line x1="19" y1="11" x2="21" y2="11" />
    </SvgBase>
  );
}

export function IconLoop(props: IconProps) {
  return (
    <SvgBase {...props}>
      <polyline points="17 2 21 6 17 10" />
      <path d="M3 11V9a3 3 0 0 1 3-3h15" />
      <polyline points="7 22 3 18 7 14" />
      <path d="M21 13v2a3 3 0 0 1-3 3H3" />
    </SvgBase>
  );
}

export function IconSpeed(props: IconProps) {
  return (
    <SvgBase {...props}>
      <polygon points="4,5 12,12 4,19" />
      <polygon points="12,5 20,12 12,19" />
    </SvgBase>
  );
}

export function IconSettings(props: IconProps) {
  return (
    <SvgBase {...props}>
      <polygon points="12,3 15,5 19,5 19,9 21,12 19,15 19,19 15,19 12,21 9,19 5,19 5,15 3,12 5,9 5,5 9,5" />
      <circle cx="12" cy="12" r="3" />
    </SvgBase>
  );
}

export function IconTrophy(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M7 4h10v6a5 5 0 0 1-10 0V4Z" />
      <path d="M7 6H4v3a3 3 0 0 0 3 3" />
      <path d="M17 6h3v3a3 3 0 0 1-3 3" />
      <line x1="12" y1="15" x2="12" y2="20" />
      <line x1="8" y1="20" x2="16" y2="20" />
    </SvgBase>
  );
}

export function IconLock(props: IconProps) {
  return (
    <SvgBase {...props}>
      <rect x="5" y="11" width="14" height="10" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
      <line x1="12" y1="15" x2="12" y2="17" />
    </SvgBase>
  );
}

export function IconCheck(props: IconProps) {
  return (
    <SvgBase {...props}>
      <polyline points="5 12 10 17 19 7" strokeWidth={2.2} />
    </SvgBase>
  );
}

export function IconBolt(props: IconProps) {
  return (
    <SvgBase {...props}>
      <polygon points="13,2 4,14 11,14 10,22 20,10 13,10" />
    </SvgBase>
  );
}

export function IconShield(props: IconProps) {
  return (
    <SvgBase {...props}>
      <polygon points="12,2 20,5 20,12 12,21 4,12 4,5" />
      <polyline points="12,6 12,17" />
      <line x1="8" y1="10" x2="16" y2="10" />
    </SvgBase>
  );
}

export function IconAlert(props: IconProps) {
  return (
    <SvgBase {...props}>
      <polygon points="12,3 22,20 2,20" />
      <line x1="12" y1="9" x2="12" y2="14" />
      <rect x="11.2" y="16.5" width="1.6" height="1.6" fill="currentColor" stroke="none" />
    </SvgBase>
  );
}

export function IconClose(props: IconProps) {
  return (
    <SvgBase {...props}>
      <line x1="6" y1="6" x2="18" y2="18" />
      <line x1="18" y1="6" x2="6" y2="18" />
    </SvgBase>
  );
}

export function IconVolume(props: IconProps) {
  return (
    <SvgBase {...props}>
      <polygon points="4,9 8,9 13,4 13,20 8,15 4,15" />
      <path d="M16.5 8.5a5 5 0 0 1 0 7" />
      <path d="M19 6a8.5 8.5 0 0 1 0 12" />
    </SvgBase>
  );
}

export function IconMute(props: IconProps) {
  return (
    <SvgBase {...props}>
      <polygon points="4,9 8,9 13,4 13,20 8,15 4,15" />
      <line x1="16" y1="9" x2="21" y2="15" />
      <line x1="21" y1="9" x2="16" y2="15" />
    </SvgBase>
  );
}

export function IconCrosshair(props: IconProps) {
  return (
    <SvgBase {...props}>
      <circle cx="12" cy="12" r="7" />
      <line x1="12" y1="2" x2="12" y2="6" />
      <line x1="12" y1="18" x2="12" y2="22" />
      <line x1="2" y1="12" x2="6" y2="12" />
      <line x1="18" y1="12" x2="22" y2="12" />
      <rect x="11" y="11" width="2" height="2" fill="currentColor" stroke="none" />
    </SvgBase>
  );
}

export function IconTerminal(props: IconProps) {
  return (
    <SvgBase {...props}>
      <rect x="3" y="4" width="18" height="16" />
      <polyline points="7 9 11 12 7 15" />
      <line x1="12" y1="15" x2="17" y2="15" />
    </SvgBase>
  );
}

export function IconStar(props: IconProps) {
  return (
    <SvgBase {...props}>
      <polygon points="12,2 14.9,8.6 22,9.3 16.6,14 18.2,21 12,17.3 5.8,21 7.4,14 2,9.3 9.1,8.6" />
    </SvgBase>
  );
}

export function IconCircle(props: IconProps) {
  return (
    <SvgBase {...props}>
      <polygon points="12,4 18,8 18,16 12,20 6,16 6,8" />
    </SvgBase>
  );
}

export function IconArrowRight(props: IconProps) {
  return (
    <SvgBase {...props}>
      <line x1="4" y1="12" x2="19" y2="12" />
      <polyline points="14 7 19 12 14 17" />
    </SvgBase>
  );
}

/* ==================== 56 Skill Tree SVG Icons ==================== */

export interface SkillIconProps extends IconProps {
  name: SkillIconId;
}

export function SkillIcon({ name, size = 22, className = '', ...rest }: SkillIconProps) {
  switch (name) {
    case 'kernel':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <polygon points="12,2 21,7 21,17 12,22 3,17 3,7" />
          <polygon points="12,7 16,12 12,17 8,12" />
          <rect x="11" y="11" width="2" height="2" fill="currentColor" stroke="none" />
        </SvgBase>
      );
    case 'blade':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <polygon points="19,3 21,5 10,16 7,17 8,14" />
          <line x1="5" y1="15" x2="9" y2="19" />
          <line x1="4" y1="20" x2="7" y2="17" />
        </SvgBase>
      );
    case 'radius':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <circle cx="12" cy="12" r="9" strokeDasharray="4 2" />
          <circle cx="12" cy="12" r="4" />
          <line x1="12" y1="1" x2="12" y2="5" />
          <line x1="12" y1="19" x2="12" y2="23" />
          <line x1="1" y1="12" x2="5" y2="12" />
          <line x1="19" y1="12" x2="23" y2="12" />
        </SvgBase>
      );
    case 'hertz':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <polyline points="2,12 6,12 8,5 11,19 14,7 16,15 18,12 22,12" />
        </SvgBase>
      );
    case 'crit':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <polygon points="12,2 15,9 22,12 15,15 12,22 9,15 2,12 9,9" />
        </SvgBase>
      );
    case 'laser':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <line x1="3" y1="20" x2="19" y2="4" strokeWidth={2.2} />
          <polyline points="14,4 20,4 20,10" />
          <line x1="4" y1="12" x2="9" y2="12" />
          <line x1="12" y1="15" x2="12" y2="20" />
        </SvgBase>
      );
    case 'pierce':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <line x1="3" y1="12" x2="21" y2="12" />
          <polyline points="16,7 21,12 16,17" />
          <line x1="9" y1="5" x2="9" y2="19" />
          <line x1="13" y1="7" x2="13" y2="17" />
        </SvgBase>
      );
    case 'crit_x':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <line x1="5" y1="5" x2="19" y2="19" strokeWidth={2} />
          <line x1="19" y1="5" x2="5" y2="19" strokeWidth={2} />
          <polygon points="12,2 14,6 10,6" fill="currentColor" stroke="none" />
          <polygon points="12,22 14,18 10,18" fill="currentColor" stroke="none" />
        </SvgBase>
      );
    case 'prism_split':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <polygon points="10,4 16,12 10,20 4,12" />
          <line x1="16" y1="12" x2="22" y2="6" />
          <line x1="16" y1="12" x2="22" y2="12" />
          <line x1="16" y1="12" x2="22" y2="18" />
        </SvgBase>
      );
    case 'overvolt':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <polygon points="14,2 5,13 11,13 10,22 19,11 13,11" />
          <line x1="3" y1="5" x2="7" y2="5" />
          <line x1="17" y1="19" x2="21" y2="19" />
        </SvgBase>
      );
    case 'boss_hunter':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <polygon points="12,2 21,12 12,22 3,12" />
          <circle cx="12" cy="12" r="3" />
          <line x1="12" y1="2" x2="12" y2="7" />
          <line x1="12" y1="17" x2="12" y2="22" />
        </SvgBase>
      );
    case 'railgun':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <line x1="2" y1="8" x2="22" y2="8" />
          <line x1="2" y1="16" x2="22" y2="16" />
          <line x1="5" y1="12" x2="22" y2="12" strokeWidth={2.4} />
          <rect x="2" y="10" width="4" height="4" />
        </SvgBase>
      );
    case 'execute':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <polygon points="12,3 19,8 19,14 12,21 5,14 5,8" />
          <line x1="8" y1="9" x2="16" y2="15" />
          <line x1="16" y1="9" x2="8" y2="15" />
        </SvgBase>
      );
    case 'super_crit':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <polygon points="12,2 14.5,8.5 21,6 16.5,12 22,16 14.5,15.5 12,22 9.5,15.5 2,16 7.5,12 3,6 9.5,8.5" />
        </SvgBase>
      );
    case 'quantum_edge':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <polygon points="18,3 21,6 9,18 4,20 6,15" />
          <polyline points="11,6 15,6 15,10" />
          <line x1="14" y1="13" x2="19" y2="18" />
        </SvgBase>
      );
    case 'singularity':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <circle cx="12" cy="12" r="3" fill="currentColor" />
          <ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(-25 12 12)" />
          <ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(35 12 12)" />
        </SvgBase>
      );
    case 'rail_max':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <line x1="2" y1="6" x2="22" y2="6" />
          <line x1="2" y1="12" x2="22" y2="12" strokeWidth={2.5} />
          <line x1="2" y1="18" x2="22" y2="18" />
          <polygon points="18,9 22,12 18,15" fill="currentColor" stroke="none" />
        </SvgBase>
      );
    case 'prism_nova':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <polygon points="12,3 15,9 21,12 15,15 12,21 9,15 3,12 9,9" />
          <line x1="4" y1="4" x2="8" y2="8" />
          <line x1="20" y1="4" x2="16" y2="8" />
          <line x1="4" y1="20" x2="8" y2="16" />
          <line x1="20" y1="20" x2="16" y2="16" />
        </SvgBase>
      );
    case 'overdrive_zero':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <polygon points="12,2 21,7 21,17 12,22 3,17 3,7" />
          <polyline points="8,14 12,8 16,14" />
          <line x1="9" y1="17" x2="15" y2="17" />
        </SvgBase>
      );
    case 'bit_chip':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <rect x="6" y="6" width="12" height="12" />
          <rect x="10" y="10" width="4" height="4" />
          <line x1="9" y1="2" x2="9" y2="6" />
          <line x1="15" y1="2" x2="15" y2="6" />
          <line x1="9" y1="18" x2="9" y2="22" />
          <line x1="15" y1="18" x2="15" y2="22" />
          <line x1="2" y1="9" x2="6" y2="9" />
          <line x1="2" y1="15" x2="6" y2="15" />
          <line x1="18" y1="9" x2="22" y2="9" />
          <line x1="18" y1="15" x2="22" y2="15" />
        </SvgBase>
      );
    case 'magnet':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <path d="M6 4v8a6 6 0 0 0 12 0V4" />
          <line x1="6" y1="8" x2="9" y2="8" />
          <line x1="15" y1="8" x2="18" y2="8" />
          <line x1="4" y1="4" x2="9" y2="4" />
          <line x1="15" y1="4" x2="20" y2="4" />
        </SvgBase>
      );
    case 'density':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <rect x="4" y="4" width="6" height="6" />
          <rect x="14" y="4" width="6" height="6" />
          <rect x="4" y="14" width="6" height="6" />
          <rect x="14" y="14" width="6" height="6" />
        </SvgBase>
      );
    case 'combo':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <polyline points="3,17 9,11 13,15 21,6" />
          <polyline points="15,6 21,6 21,12" />
        </SvgBase>
      );
    case 'vault':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <rect x="3" y="4" width="18" height="16" />
          <circle cx="12" cy="12" r="4" />
          <line x1="12" y1="8" x2="12" y2="16" />
          <line x1="8" y1="12" x2="16" y2="12" />
        </SvgBase>
      );
    case 'compress':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <polyline points="4,8 9,8 9,3" />
          <polyline points="20,8 15,8 15,3" />
          <polyline points="4,16 9,16 9,21" />
          <polyline points="20,16 15,16 15,21" />
          <rect x="10" y="10" width="4" height="4" />
        </SvgBase>
      );
    case 'refinery':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <polygon points="4,4 20,4 14,12 14,20 10,18 10,12" />
        </SvgBase>
      );
    case 'synth_convert':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <polyline points="16,3 20,7 16,11" />
          <line x1="4" y1="7" x2="20" y2="7" />
          <polyline points="8,13 4,17 8,21" />
          <line x1="4" y1="17" x2="20" y2="17" />
        </SvgBase>
      );
    case 'bounty':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <polygon points="12,2 19,7 19,17 12,22 5,17 5,7" />
          <polygon points="12,7 16,12 12,17 8,12" />
        </SvgBase>
      );
    case 'wave_accel':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <polyline points="3,7 9,12 3,17" />
          <polyline points="10,7 16,12 10,17" />
          <polyline points="17,7 22,12 17,17" />
        </SvgBase>
      );
    case 'quantum_sieve':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <polygon points="12,2 20,9 12,22 4,9" />
          <line x1="7" y1="13" x2="17" y2="13" />
          <line x1="9" y1="17" x2="15" y2="17" />
        </SvgBase>
      );
    case 'ledger':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <rect x="4" y="3" width="16" height="18" />
          <line x1="8" y1="8" x2="16" y2="8" />
          <line x1="8" y1="12" x2="16" y2="12" />
          <line x1="8" y1="16" x2="13" y2="16" />
        </SvgBase>
      );
    case 'timer':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <circle cx="12" cy="13" r="8" />
          <line x1="12" y1="13" x2="12" y2="8" />
          <line x1="12" y1="13" x2="15" y2="15" />
          <line x1="9" y1="2" x2="15" y2="2" />
        </SvgBase>
      );
    case 'emp':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="5" strokeDasharray="3 2" />
          <polygon points="13,7 9,12 12,12 11,17 15,12 12,12" />
        </SvgBase>
      );
    case 'shield':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <polygon points="12,2 20,5 20,12 12,21 4,12 4,5" />
          <line x1="12" y1="6" x2="12" y2="17" />
          <line x1="8" y1="10" x2="16" y2="10" />
        </SvgBase>
      );
    case 'dynamo':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <circle cx="12" cy="12" r="8" />
          <polyline points="12,4 14,10 20,12 14,14 12,20 10,14 4,12 10,10" />
        </SvgBase>
      );
    case 'siphon':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <polyline points="4,12 12,12 12,4" />
          <polyline points="20,12 12,12 12,20" />
          <circle cx="12" cy="12" r="8" strokeDasharray="4 3" />
        </SvgBase>
      );
    case 'overdrive':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <polygon points="12,3 21,19 3,19" />
          <polyline points="8,16 12,10 16,16" />
        </SvgBase>
      );
    case 'vortex':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <circle cx="12" cy="12" r="9" strokeDasharray="10 4" />
          <circle cx="12" cy="12" r="5" strokeDasharray="6 3" />
          <circle cx="12" cy="12" r="1.5" fill="currentColor" />
        </SvgBase>
      );
    case 'battery':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <rect x="4" y="7" width="14" height="10" />
          <line x1="18" y1="10" x2="21" y2="10" />
          <line x1="18" y1="14" x2="21" y2="14" />
          <line x1="8" y1="10" x2="8" y2="14" />
          <line x1="11" y1="10" x2="11" y2="14" />
          <line x1="14" y1="10" x2="14" y2="14" />
        </SvgBase>
      );
    case 'echo_nova':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <polygon points="12,3 20,12 12,21 4,12" />
          <polygon points="12,7 16,12 12,17 8,12" />
        </SvgBase>
      );
    case 'fever':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <polygon points="12,2 16,9 14,14 19,12 16,21 8,21 5,13 9,10" />
        </SvgBase>
      );
    case 'auto_emp':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <rect x="4" y="4" width="16" height="16" />
          <polygon points="13,7 9,12 12,12 11,17 15,12 12,12" />
        </SvgBase>
      );
    case 'supernova':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <circle cx="12" cy="12" r="4" />
          <line x1="12" y1="2" x2="12" y2="6" />
          <line x1="12" y1="18" x2="12" y2="22" />
          <line x1="2" y1="12" x2="6" y2="12" />
          <line x1="18" y1="12" x2="22" y2="12" />
          <line x1="5" y1="5" x2="8" y2="8" />
          <line x1="19" y1="5" x2="16" y2="8" />
          <line x1="5" y1="19" x2="8" y2="16" />
          <line x1="19" y1="19" x2="16" y2="16" />
        </SvgBase>
      );
    case 'chain':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <polyline points="4,18 9,10 14,14 20,5" strokeWidth={2} />
          <circle cx="4" cy="18" r="1.5" fill="currentColor" />
          <circle cx="20" cy="5" r="1.5" fill="currentColor" />
        </SvgBase>
      );
    case 'blast':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <polygon points="12,2 15,8 21,6 17,12 22,16 15,16 14,22 10,16 3,17 7,11 3,6 9,8" />
        </SvgBase>
      );
    case 'drone':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <polygon points="12,4 20,12 12,16 4,12" />
          <line x1="6" y1="6" x2="2" y2="6" />
          <line x1="18" y1="6" x2="22" y2="6" />
          <line x1="12" y1="16" x2="12" y2="20" />
        </SvgBase>
      );
    case 'orbital':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <circle cx="12" cy="12" r="3" />
          <ellipse cx="12" cy="12" rx="10" ry="4.5" transform="rotate(-30 12 12)" />
          <circle cx="19" cy="8" r="1.5" fill="currentColor" />
        </SvgBase>
      );
    case 'ricochet':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <polyline points="3,17 9,5 15,18 21,7" />
          <polyline points="17,7 21,7 21,11" />
        </SvgBase>
      );
    case 'rift':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <polygon points="12,2 19,12 12,22 5,12" />
          <line x1="12" y1="6" x2="12" y2="18" />
          <circle cx="12" cy="12" r="2" fill="currentColor" />
        </SvgBase>
      );
    case 'barrage':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <line x1="6" y1="3" x2="6" y2="16" />
          <line x1="12" y1="2" x2="12" y2="19" strokeWidth={2.2} />
          <line x1="18" y1="3" x2="18" y2="16" />
          <ellipse cx="12" cy="20" rx="8" ry="2" />
        </SvgBase>
      );
    case 'mirror':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <polygon points="9,4 15,12 9,20 3,12" />
          <polygon points="15,4 21,12 15,20 9,12" strokeDasharray="3 2" />
        </SvgBase>
      );
    case 'sector':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <rect x="3" y="3" width="8" height="8" />
          <rect x="13" y="3" width="8" height="8" />
          <rect x="3" y="13" width="8" height="8" />
          <polygon points="17,13 21,17 17,21 13,17" />
        </SvgBase>
      );
    case 'boss_skull':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <polygon points="5,5 19,5 21,13 17,16 17,20 7,20 7,16 3,13" />
          <rect x="8" y="10" width="2.5" height="2.5" fill="currentColor" stroke="none" />
          <rect x="13.5" y="10" width="2.5" height="2.5" fill="currentColor" stroke="none" />
          <line x1="10" y1="17" x2="10" y2="20" />
          <line x1="14" y1="17" x2="14" y2="20" />
        </SvgBase>
      );
    case 'clock':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <polygon points="6,3 18,3 18,7 14,12 18,17 18,21 6,21 6,17 10,12 6,7" />
        </SvgBase>
      );
    case 'crown_omega':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <polygon points="3,18 5,7 9,12 12,5 15,12 19,7 21,18" />
          <line x1="4" y1="21" x2="20" y2="21" />
        </SvgBase>
      );
    case 'ai_bot':
      return (
        <SvgBase size={size} className={className} {...rest}>
          <rect x="5" y="7" width="14" height="11" />
          <line x1="12" y1="3" x2="12" y2="7" />
          <rect x="8" y="10.5" width="2.5" height="2.5" fill="currentColor" stroke="none" />
          <rect x="13.5" y="10.5" width="2.5" height="2.5" fill="currentColor" stroke="none" />
          <line x1="9" y1="15" x2="15" y2="15" />
        </SvgBase>
      );
    default: {
      const _exhaustive: never = name;
      void _exhaustive;
      return (
        <SvgBase size={size} className={className} {...rest}>
          <polygon points="12,3 20,12 12,21 4,12" />
        </SvgBase>
      );
    }
  }
}
