import { Loader2 } from 'lucide-react';

export default function Loader({ fullScreen = false, size = 'medium', text }) {
    const resolvedText = text !== undefined ? text : (size === 'small' ? '' : 'Loading...');
    const sizeClasses = {
        small: 'w-4 h-4',
        medium: 'w-8 h-8',
        large: 'w-12 h-12'
    };

    const iconSize = sizeClasses[size] || sizeClasses.medium;

    if (fullScreen) {
        return (
            <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex flex-col items-center justify-center">
                <Loader2 className={`${iconSize} animate-spin text-primary mb-4`} />
                {resolvedText && <p className="text-text-muted font-medium animate-pulse">{resolvedText}</p>}
            </div>
        );
    }

    if (size === 'small') {
        return (
            <span className="inline-flex items-center justify-center gap-2 leading-none">
                <Loader2 className={`${iconSize} animate-spin shrink-0`} />
                {resolvedText && <span>{resolvedText}</span>}
            </span>
        );
    }

    return (
        <div className="flex flex-col items-center justify-center p-4">
             <Loader2 className={`${iconSize} animate-spin text-primary mb-2`} />
             {resolvedText && <p className="text-sm text-text-muted">{resolvedText}</p>}
        </div>
    );
}
