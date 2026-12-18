import Link from "next/link";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import HeroSlider from "@/components/HeroSlider";
import HomeTournamentsSection from "@/components/HomeTournamentsSection";
import FaqSection from "@/components/FaqSection";
import Card from "@/components/ui/Card";
import Button from "@/components/ui/Button";
import { Zap, Flame, Trophy, Newspaper, BookOpen, ArrowRight } from "lucide-react";

export default function Home() {
  return (
    <div className="min-h-screen bg-background text-text-main font-sans selection:bg-primary/30">
      <Navbar />

      {/* Badminton Hero Slider */}
      <HeroSlider />

      {/* Live Academy Tournaments Open for Player Registration */}
      <HomeTournamentsSection />

      {/* Why Badminton? Player Attraction & Quick Rules Teaser */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 border-b border-white/10">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-primary/15 border border-primary/35 text-primary text-xs font-semibold uppercase tracking-wider">
                <Zap className="w-3.5 h-3.5" />
                The World&apos;s Fastest Racket Sport
              </div>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight leading-tight">
                Built for Speed, Reflexes &amp;{' '}
                <span className="text-primary">Competitive Thrill</span>
              </h2>
              <p className="text-text-muted text-base sm:text-lg leading-relaxed">
                With smashes clocking up to 565 km/h and non-stop rallies burning over 500 kcal per hour,
                badminton challenges every muscle and sharpens split-second decision-making. Explore official
                BWF rules or catch live global badminton headlines.
              </p>

              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <Link href="/badminton" className="w-full sm:w-auto">
                  <Button size="md" className="w-full sm:w-auto">
                    <BookOpen className="w-4 h-4 mr-2" />
                    Badminton Rules &amp; Guide
                    <ArrowRight className="w-4 h-4 ml-2" />
                  </Button>
                </Link>
                <Link href="/news" className="w-full sm:w-auto">
                  <Button variant="secondary" size="md" className="w-full sm:w-auto">
                    <Newspaper className="w-4 h-4 mr-2" />
                    Live Badminton News
                  </Button>
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Card className="p-5 border-primary/25">
                <Zap className="w-6 h-6 text-primary mb-3" />
                <div className="text-2xl font-extrabold text-primary mb-1">565 km/h</div>
                <div className="text-sm font-semibold text-white mb-1">Record Smash Speed</div>
                <p className="text-xs text-text-muted leading-relaxed">
                  Faster than any other racket sport, rewarding crisp timing and explosive footwork.
                </p>
              </Card>
              <Card className="p-5 border-secondary/30">
                <Flame className="w-6 h-6 text-secondary mb-3" />
                <div className="text-2xl font-extrabold text-secondary mb-1">500+ kcal/hr</div>
                <div className="text-sm font-semibold text-white mb-1">Total Body Fitness</div>
                <p className="text-xs text-text-muted leading-relaxed">
                  High-intensity rallies build stamina, agility, balance, and cardiovascular endurance.
                </p>
              </Card>
              <Card className="p-5 border-secondary/30">
                <Trophy className="w-6 h-6 text-secondary mb-3" />
                <div className="text-2xl font-extrabold text-white mb-1">21 Points</div>
                <div className="text-sm font-semibold text-white mb-1">Official BWF Scoring</div>
                <p className="text-xs text-text-muted leading-relaxed">
                  Best of 3 games using rally-point scoring with 2-point deuce at 20-all and a 30-point cap.
                </p>
              </Card>
              <Card className="p-5 border-primary/25">
                <Newspaper className="w-6 h-6 text-primary mb-3" />
                <div className="text-2xl font-extrabold text-primary mb-1">Live Feed</div>
                <div className="text-sm font-semibold text-white mb-1">BWF &amp; India Headlines</div>
                <p className="text-xs text-text-muted leading-relaxed">
                  Follow live tournaments, player milestones, and pro training tips updated automatically.
                </p>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-24 bg-surface/30 relative">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-white mb-4">Everything you need to run a league</h2>
            <p className="text-text-muted text-lg">
              From local brackets to global championships, Play Nexa scales with your ambition.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <Card hoverEffect={true}>
              <div className="h-12 w-12 rounded-lg bg-primary/20 flex items-center justify-center mb-6">
                <svg className="w-6 h-6 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                </svg>
              </div>
              <h3 className="text-xl font-bold text-white mb-3">Badminton Support</h3>
              <p className="text-text-muted leading-relaxed">
                Specialized brackets and scoring for Badminton. Singles, Doubles, and Team events supported.
              </p>
            </Card>

            <Card hoverEffect={true}>
               <div className="h-12 w-12 rounded-lg bg-secondary/20 flex items-center justify-center mb-6">
                <svg className="w-6 h-6 text-secondary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
              </div>
              <h3 className="text-xl font-bold text-white mb-3">Real-time Brackets</h3>
              <p className="text-text-muted leading-relaxed">
                Live updating brackets that you can embed on your own site. Players see results instantly as they happen.
              </p>
            </Card>

            <Card hoverEffect={true}>
               <div className="h-12 w-12 rounded-lg bg-purple-500/20 flex items-center justify-center mb-6">
                <svg className="w-6 h-6 text-purple-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
              </div>
              <h3 className="text-xl font-bold text-white mb-3">Team Management</h3>
              <p className="text-text-muted leading-relaxed">
                Seamless registration for solo players and teams. Manage rosters, check-ins, and payments in one place.
              </p>
            </Card>
          </div>
        </div>
      </section>

      {/* Standard FAQ Section */}
      <FaqSection showMoreLink={true} />

      <Footer />
    </div>
  );
}
