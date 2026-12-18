import { NextResponse } from 'next/server';
import { Country, State, City } from 'country-state-city';

const COUNTRY_ALIASES = {
    usa: 'US',
    'u.s.a': 'US',
    'u.s.a.': 'US',
    'united states of america': 'US',
    uk: 'GB',
    'u.k.': 'GB',
    uae: 'AE'
};

function findCountry(countryQuery) {
    if (!countryQuery) return null;
    const trimmed = countryQuery.trim();
    const lower = trimmed.toLowerCase();

    const aliasIso = COUNTRY_ALIASES[lower];
    if (aliasIso) {
        return Country.getCountryByCode(aliasIso) || null;
    }

    const byCode = Country.getCountryByCode(trimmed.toUpperCase());
    if (byCode) return byCode;

    const all = Country.getAllCountries();
    return all.find((c) => c.name.toLowerCase() === lower) || null;
}

function findState(countryCode, stateQuery) {
    if (!countryCode || !stateQuery) return null;
    const trimmed = stateQuery.trim();
    const lower = trimmed.toLowerCase();

    const byCode = State.getStateByCodeAndCountry(trimmed.toUpperCase(), countryCode);
    if (byCode) return byCode;

    const allStates = State.getStatesOfCountry(countryCode);
    return allStates.find((s) => s.name.toLowerCase() === lower) || null;
}

const CACHE_HEADERS = {
    'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800'
};

// GET /api/locations
// - no params: returns all countries
// - ?country=India: returns all states for that country
// - ?country=India&state=Karnataka: returns all cities for that country + state
export async function GET(req) {
    try {
        const { searchParams } = new URL(req.url);
        const countryParam = searchParams.get('country');
        const stateParam = searchParams.get('state');

        // 1. Return all countries
        if (!countryParam) {
            const countries = Country.getAllCountries()
                .map((c) => ({ name: c.name, isoCode: c.isoCode }))
                .sort((a, b) => a.name.localeCompare(b.name));

            return NextResponse.json({ countries }, { headers: CACHE_HEADERS });
        }

        const matchedCountry = findCountry(countryParam);
        if (!matchedCountry) {
            return NextResponse.json(
                { country: countryParam, isoCode: null, states: [], cities: [] },
                { headers: CACHE_HEADERS }
            );
        }

        // 2. Return states for a country
        if (!stateParam) {
            const states = State.getStatesOfCountry(matchedCountry.isoCode)
                .map((s) => ({ name: s.name, isoCode: s.isoCode }))
                .sort((a, b) => a.name.localeCompare(b.name));

            return NextResponse.json(
                {
                    country: matchedCountry.name,
                    isoCode: matchedCountry.isoCode,
                    states
                },
                { headers: CACHE_HEADERS }
            );
        }

        // 3. Return cities for a country + state
        const matchedState = findState(matchedCountry.isoCode, stateParam);
        if (!matchedState) {
            return NextResponse.json(
                {
                    country: matchedCountry.name,
                    state: stateParam,
                    cities: []
                },
                { headers: CACHE_HEADERS }
            );
        }

        const rawCities = City.getCitiesOfState(matchedCountry.isoCode, matchedState.isoCode);
        const uniqueCities = Array.from(new Set(rawCities.map((c) => c.name))).sort((a, b) =>
            a.localeCompare(b)
        );

        return NextResponse.json(
            {
                country: matchedCountry.name,
                state: matchedState.name,
                cities: uniqueCities
            },
            { headers: CACHE_HEADERS }
        );
    } catch (error) {
        console.error('Error loading locations:', error);
        return NextResponse.json({ message: 'Failed to load locations' }, { status: 500 });
    }
}
