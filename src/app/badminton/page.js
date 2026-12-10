import Link from 'next/link';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import FaqSection from '@/components/FaqSection';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Breadcrumbs from '@/components/ui/Breadcrumbs';
import {
    Zap,
    Flame,
    Brain,
    Users,
    Trophy,
    Ruler,
    ShieldAlert,
    CheckCircle2,
    Newspaper,
    ArrowRight,
    Award,
    Activity
} from 'lucide-react';

export const metadata = {
    title: 'Badminton Guide & Official BWF Rules | TourSoft',
    description:
        'Discover why badminton is the world&apos;s fastest racket sport, master official BWF scoring, court dimensions, serving rules, faults, and essential equipment.'
};

const HIGHLIGHTS = [
    {
        icon: Zap,
        stat: '565 km/h',
        title: 'Fastest Racket Sport',
        description:
            'A pro badminton smash travels faster than a Formula 1 car, demanding lightning-fast anticipation and explosive footwork.',
        accent: 'text-primary'
    },
    {
        icon: Flame,
        stat: '500+ kcal/hr',
        title: 'Full-Body Conditioning',
        description:
            'Constant lunges, jumps, and directional sprints burn calories rapidly while building core strength, stamina, and agility.',
        accent: 'text-secondary'
    },
    {
        icon: Brain,
        stat: '0.2s Reflexes',
        title: 'Tactical Mind Game',
        description:
            'Every rally blends deception, net control, clear-drop-smash combinations, and split-second court positioning.',
        accent: 'text-primary'
    },
    {
        icon: Users,
        stat: 'Ages 6 to 70+',
        title: 'Inclusive & Social',
        description:
            'Easy to pick up for beginners yet endlessly deep for competitive Singles, Doubles, and Mixed Doubles athletes.',
        accent: 'text-secondary'
    }
];

const RULES_CARDS = [
    {
        icon: Trophy,
        badge: 'Scoring',
        title: '21-Point Rally System',
        points: [
            'Matches are played as the best of 3 games to 21 points.',
            'Rally-point scoring: every rally awards a point regardless of who served.',
            'At 20-all, a side must lead by 2 clear points (deuce) to win the game.',
            'At 29-all, the side winning the 30th point wins the game.',
            'Players change ends after each game and at 11 points in the deciding 3rd game.'
        ]
    },
    {
        icon: Activity,
        badge: 'Service',
        title: 'Official Serving Rules',
        points: [
            'Serves are always hit diagonally across the net into the opposite service court.',
            'Even server score (0, 2, 4...): serve from the right court. Odd score (1, 3, 5...): serve from the left court.',
            'The whole shuttlecock must be below 1.15 m from the court surface at the instant of racket contact.',
            'Both feet must remain stationary and in contact with the court until the shuttle is struck.',
            'In Doubles, only one serve is allowed per side before service passes to the opponents.'
        ]
    },
    {
        icon: Ruler,
        badge: 'Court & Net',
        title: 'Standard Court Dimensions',
        points: [
            'Total court length: 13.40 m (44 ft) for both Singles and Doubles.',
            'Doubles width: 6.10 m (20 ft) using the outer sidelines; Singles width: 5.18 m (17 ft) using inner sidelines.',
            'Net height: 1.524 m (5 ft) at the center and 1.55 m (5 ft 1 in) at the posts.',
            'Short service line: 1.98 m from the net; doubles long service line sits 0.76 m inside the back boundary.',
            'A shuttle landing directly on a boundary line is always counted as IN.'
        ]
    },
    {
        icon: ShieldAlert,
        badge: 'Faults & Lets',
        title: 'Common Faults & Replays',
        points: [
            'Fault: Shuttle lands outside the boundary lines, passes through/under the net, or fails to cross the net.',
            'Fault: Touching the net or posts with your racket, body, or clothing while the shuttle is in play.',
            'Fault: Hitting the shuttle twice in a row (double hit) or striking it before it crosses to your side of the net.',
            'Let (Rally Replayed): Called if the server serves before the receiver is ready, or an unforeseen hindrance occurs.',
            'Let: Also called if the shuttle catches on the net and remains suspended on top during a rally (not on serve).'
        ]
    }
];

const GEAR_GUIDE = [
    {
        title: 'Badminton Racket',
        detail:
            'Beginners thrive with lightweight (4U, 80-84g) even-balanced rackets strung at 22-24 lbs; advanced attackers often prefer head-heavy frames at 26-30 lbs.'
    },
    {
        title: 'Shuttlecocks',
        detail:
            'Goose/duck feather shuttles offer crisp flight and tournament feel; nylon shuttles provide superior durability for daily academy drills and practice.'
    },
    {
        title: 'Non-Marking Court Shoes',
        detail:
            'Gum-rubber non-marking soles with lateral ankle support protect joints during quick lunges and preserve wooden or synthetic court surfaces.'
    }
];

export default function BadmintonGuidePage() {
    return (
        <div className="min-h-screen bg-background text-white flex flex-col">
            <Navbar />

            <main className="flex-1 pt-24 pb-12">
                {/* Breadcrumbs */}
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-6">
                    <Breadcrumbs
                        items={[
                            { label: 'Home', href: '/' },
                            { label: 'Badminton Guide & Rules' }
                        ]}
                    />
                </div>

                {/* Hero Section */}
                <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-16">
                    <div className="relative rounded-3xl overflow-hidden border border-white/10 bg-surface p-6 sm:p-10 md:p-14">
                        <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-primary/10 blur-3xl pointer-events-none" />
                        <div className="absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-secondary/15 blur-3xl pointer-events-none" />

                        <div className="relative z-10 max-w-3xl">
                            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-primary/15 border border-primary/35 text-primary text-xs font-semibold uppercase tracking-wider mb-5">
                                <Award className="w-3.5 h-3.5" />
                                Official Sport Guide &amp; BWF Rules
                            </div>

                            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight mb-5">
                                Step Onto the Court.{' '}
                                <span className="text-primary">Play the Fastest</span>{' '}
                                <span className="text-secondary">Racket Sport</span> on Earth.
                            </h1>

                            <p className="text-gray-300 text-base sm:text-lg leading-relaxed mb-8">
                                Whether you are picking up a racket for the first time or preparing for
                                state and national tournaments, mastering badminton&apos;s pace, footwork,
                                and official BWF rules unlocks a lifetime of fitness, focus, and competitive thrill.
                            </p>

                            <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
                                <Link href="/signup" className="w-full sm:w-auto">
                                    <Button size="lg" className="w-full sm:w-auto">
                                        Player Registration
                                        <ArrowRight className="w-4 h-4 ml-2" />
                                    </Button>
                                </Link>
                                <Link href="/news" className="w-full sm:w-auto">
                                    <Button variant="secondary" size="lg" className="w-full sm:w-auto">
                                        <Newspaper className="w-4 h-4 mr-2" />
                                        Live Badminton News
                                    </Button>
                                </Link>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Why Play Badminton Stats */}
                <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-20">
                    <div className="text-center mb-10">
                        <h2 className="text-2xl sm:text-4xl font-bold mb-3">
                            Why Players Love <span className="text-primary">Badminton</span>
                        </h2>
                        <p className="text-gray-400 text-sm sm:text-base max-w-2xl mx-auto">
                            Explosive athleticism meets sharp court strategy in a sport anyone can start today.
                        </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                        {HIGHLIGHTS.map((item) => {
                            const Icon = item.icon;
                            return (
                                <Card key={item.title} className="p-6 flex flex-col h-full">
                                    <div className="w-11 h-11 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center mb-4">
                                        <Icon className={`w-5 h-5 ${item.accent}`} />
                                    </div>
                                    <div className={`text-2xl sm:text-3xl font-extrabold mb-1 ${item.accent}`}>
                                        {item.stat}
                                    </div>
                                    <h3 className="text-lg font-bold text-white mb-2">{item.title}</h3>
                                    <p className="text-sm text-gray-400 leading-relaxed flex-1">
                                        {item.description}
                                    </p>
                                </Card>
                            );
                        })}
                    </div>
                </section>

                {/* Official Rules Section */}
                <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-20">
                    <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
                        <div>
                            <span className="text-xs font-semibold uppercase tracking-wider text-secondary">
                                BWF Standard Guidelines
                            </span>
                            <h2 className="text-2xl sm:text-4xl font-bold mt-1">
                                Official Badminton Rules at a Glance
                            </h2>
                        </div>
                        <p className="text-sm text-gray-400 max-w-md">
                            Key rules every tournament player, coach, and referee follows on court.
                        </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {RULES_CARDS.map((rule) => {
                            const Icon = rule.icon;
                            return (
                                <Card key={rule.title} className="p-6 sm:p-7">
                                    <div className="flex items-center justify-between gap-3 mb-4">
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-xl bg-primary/15 border border-primary/30 flex items-center justify-center">
                                                <Icon className="w-5 h-5 text-primary" />
                                            </div>
                                            <h3 className="text-lg sm:text-xl font-bold text-white">
                                                {rule.title}
                                            </h3>
                                        </div>
                                        <span className="text-[11px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full bg-secondary/15 text-secondary border border-secondary/30">
                                            {rule.badge}
                                        </span>
                                    </div>

                                    <ul className="space-y-2.5">
                                        {rule.points.map((point) => (
                                            <li key={point} className="flex items-start gap-2.5 text-sm text-gray-300 leading-relaxed">
                                                <CheckCircle2 className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                                                <span>{point}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </Card>
                            );
                        })}
                    </div>
                </section>

                {/* Essential Equipment Guide */}
                <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-12">
                    <div className="rounded-3xl bg-surface border border-white/10 p-6 sm:p-10">
                        <div className="mb-8">
                            <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                                Court Ready
                            </span>
                            <h2 className="text-2xl sm:text-3xl font-bold mt-1">
                                Essential Gear for New &amp; Competitive Players
                            </h2>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                            {GEAR_GUIDE.map((gear) => (
                                <div
                                    key={gear.title}
                                    className="p-5 rounded-2xl bg-background/70 border border-white/10"
                                >
                                    <h3 className="text-base font-bold text-white mb-2">{gear.title}</h3>
                                    <p className="text-sm text-gray-400 leading-relaxed">{gear.detail}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>

                {/* Standard FAQ Accordion */}
                <FaqSection />
            </main>

            <Footer />
        </div>
    );
}
