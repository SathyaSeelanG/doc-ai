import { useEffect } from 'react';

const ALL_FONTS = [
    'Inter', 'Roboto', 'Open Sans', 'Lato', 'Montserrat', 'Oswald', 'Source Sans Pro',
    'Slabo 27px', 'Raleway', 'PT Sans', 'Merriweather', 'Nunito', 'Lora',
    'Playfair Display', 'Kanit', 'Rubik', 'Noto Sans', 'Poppins', 'PT Serif',
    'Muli', 'Titillium Web', 'Ubuntu', 'Libre Baskerville', 'Arvo', 'Josefin Sans',
    'Quicksand', 'Fira Sans', 'Dosis', 'Inconsolata', 'Pacifico', 'Caveat',
    'Dancing Script', 'Great Vibes', 'Satisfy', 'Lobster', 'Abel', 'Asap',
    'Cabin', 'Exo', 'Crimson Text', 'Bebas Neue', 'Hind', 'Karma', 'Rajdhani', 'Teko',
];

const SYSTEM_FONTS = new Set(['Arial', 'Helvetica', 'Times New Roman', 'Georgia', 'Courier New']);

/**
 * Loads Google Fonts for the editor in batched <link> tags (max 15 per chunk).
 * Cleans up the <link> elements on unmount.
 */
export function useFontLoader() {
    useEffect(() => {
        const googleFonts = ALL_FONTS.filter(f => !SYSTEM_FONTS.has(f));

        const chunks: string[][] = [];
        for (let i = 0; i < googleFonts.length; i += 15) {
            chunks.push(googleFonts.slice(i, i + 15));
        }

        const links = chunks.map(chunk => {
            const familyParams = chunk
                .map(f => `family=${f.replace(/ /g, '+')}:wght@400;500;600;700`)
                .join('&');
            const link = document.createElement('link');
            link.href = `https://fonts.googleapis.com/css2?${familyParams}&display=swap`;
            link.rel = 'stylesheet';
            document.head.appendChild(link);
            return link;
        });

        return () => {
            links.forEach(link => {
                if (document.head.contains(link)) {
                    document.head.removeChild(link);
                }
            });
        };
    }, []);
}
