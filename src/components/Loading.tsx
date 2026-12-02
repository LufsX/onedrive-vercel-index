'use client'

const iconSizes = {
  sm: 'h-4 w-4',
  md: 'h-5 w-5',
} as const

export type LoadingIconSize = keyof typeof iconSizes

const Loading: React.FC<{ loadingText: string; className?: string }> = ({ loadingText, className = '' }) => {
  return (
    <div
      className={`fade-in flex min-h-[120px] items-center justify-center gap-2 rounded py-10 text-sm leading-5 dark:text-white ${className}`.trim()}
    >
      <LoadingIcon size="md" className="shrink-0" />
      <div>{loadingText}</div>
    </div>
  )
}

export const LoadingIcon: React.FC<{ size?: LoadingIconSize; className?: string }> = ({
  size = 'sm',
  className = '',
}) => {
  return (
    <svg
      className={`motion-safe:animate-spin ${iconSizes[size]} ${className}`.trim()}
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
      />
    </svg>
  )
}

export default Loading
