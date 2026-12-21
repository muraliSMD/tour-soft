"use client";

import { useEffect } from 'react';
import Script from 'next/script';

function injectRawHtmlSnippet(target, htmlString, markerAttr) {
    if (!target || !htmlString || !htmlString.trim()) return [];
    const createdNodes = [];
    const template = document.createElement('template');
    template.innerHTML = htmlString.trim();

    Array.from(template.content.childNodes).forEach((node) => {
        if (node.nodeType === Node.ELEMENT_NODE && node.tagName === 'SCRIPT') {
            const script = document.createElement('script');
            Array.from(node.attributes).forEach((attr) => {
                script.setAttribute(attr.name, attr.value);
            });
            script.textContent = node.textContent || '';
            script.setAttribute(markerAttr, 'true');
            target.appendChild(script);
            createdNodes.push(script);
        } else if (node.nodeType === Node.ELEMENT_NODE) {
            const clone = node.cloneNode(true);
            clone.setAttribute(markerAttr, 'true');
            target.appendChild(clone);
            createdNodes.push(clone);
        }
    });

    return createdNodes;
}

export default function SeoScripts({ settings }) {
    const gaId = settings?.googleAnalyticsId?.trim() || '';
    const gtmId = settings?.googleTagManagerId?.trim() || '';
    const metaPixelId = settings?.metaPixelId?.trim() || '';
    const clarityId = settings?.microsoftClarityId?.trim() || '';
    const customHeadCode = settings?.customHeadCode?.trim() || '';
    const customBodyCode = settings?.customBodyCode?.trim() || '';

    // Inject custom head/body code snippets safely on the client without hydration warnings
    useEffect(() => {
        const addedHead = injectRawHtmlSnippet(document.head, customHeadCode, 'data-seo-custom-head');
        const addedBody = injectRawHtmlSnippet(document.body, customBodyCode, 'data-seo-custom-body');

        return () => {
            addedHead.forEach((n) => n.remove());
            addedBody.forEach((n) => n.remove());
        };
    }, [customHeadCode, customBodyCode]);

    return (
        <>
            {/* Google Tag Manager */}
            {gtmId && (
                <>
                    <Script id="google-tag-manager" strategy="afterInteractive">
                        {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer',${JSON.stringify(gtmId)});`}
                    </Script>
                    <noscript>
                        <iframe
                            src={`https://www.googletagmanager.com/ns.html?id=${encodeURIComponent(gtmId)}`}
                            height="0"
                            width="0"
                            style={{ display: 'none', visibility: 'hidden' }}
                            title="Google Tag Manager"
                        />
                    </noscript>
                </>
            )}

            {/* Google Analytics (GA4) */}
            {gaId && (
                <>
                    <Script
                        src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`}
                        strategy="afterInteractive"
                    />
                    <Script id="google-analytics-ga4" strategy="afterInteractive">
                        {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', ${JSON.stringify(gaId)});`}
                    </Script>
                </>
            )}

            {/* Meta (Facebook) Pixel */}
            {metaPixelId && (
                <Script id="meta-pixel" strategy="afterInteractive">
                    {`!function(f,b,e,v,n,t,s)
{if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};
if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];
s.parentNode.insertBefore(t,s)}(window, document,'script',
'https://connect.facebook.net/en_US/fbevents.js');
fbq('init', ${JSON.stringify(metaPixelId)});
fbq('track', 'PageView');`}
                </Script>
            )}

            {/* Microsoft Clarity */}
            {clarityId && (
                <Script id="microsoft-clarity" strategy="afterInteractive">
                    {`(function(c,l,a,r,i,t,y){
c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
})(window, document, "clarity", "script", ${JSON.stringify(clarityId)});`}
                </Script>
            )}
        </>
    );
}
