import { useState } from 'react';
import { Building2, MapPin, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { CityRecord, CityVenue } from '../../types';

interface AdminCitiesProps {
  cities: CityRecord[];
  onAddCity: (input: { name: string; state?: string }) => Promise<void> | void;
  onUpdateCity: (cityId: string, updates: { name?: string; state?: string }) => Promise<void> | void;
  onDeleteCity: (cityId: string) => Promise<void> | void;
  onAddVenue: (
    cityId: string,
    input: { name: string; type?: string; address?: string }
  ) => Promise<void> | void;
  onUpdateVenue: (
    cityId: string,
    venueId: string,
    updates: { name?: string; type?: string; address?: string }
  ) => Promise<void> | void;
  onDeleteVenue: (cityId: string, venueId: string) => Promise<void> | void;
}

export function AdminCities({
  cities,
  onAddCity,
  onUpdateCity,
  onDeleteCity,
  onAddVenue,
  onUpdateVenue,
  onDeleteVenue,
}: AdminCitiesProps) {
  const [cityModal, setCityModal] = useState<{ mode: 'add' | 'edit'; city?: CityRecord } | null>(
    null
  );
  const [cityName, setCityName] = useState('');
  const [cityState, setCityState] = useState('');

  const [venueModal, setVenueModal] = useState<{
    mode: 'add' | 'edit';
    city: CityRecord;
    venue?: CityVenue;
  } | null>(null);
  const [venueName, setVenueName] = useState('');
  const [venueType, setVenueType] = useState('Luxury Hotel & Convention');
  const [venueAddress, setVenueAddress] = useState('');

  const openAddCity = () => {
    setCityModal({ mode: 'add' });
    setCityName('');
    setCityState('');
  };

  const openEditCity = (city: CityRecord) => {
    setCityModal({ mode: 'edit', city });
    setCityName(city.name);
    setCityState(city.state || '');
  };

  const handleSaveCity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cityName.trim() || !cityModal) return;
    if (cityModal.mode === 'add') {
      await onAddCity({ name: cityName.trim(), state: cityState.trim() });
    } else if (cityModal.city) {
      await onUpdateCity(cityModal.city.id, { name: cityName.trim(), state: cityState.trim() });
    }
    setCityModal(null);
  };

  const openAddVenue = (city: CityRecord) => {
    setVenueModal({ mode: 'add', city });
    setVenueName('');
    setVenueType('Luxury Hotel & Convention');
    setVenueAddress('');
  };

  const openEditVenue = (city: CityRecord, venue: CityVenue) => {
    setVenueModal({ mode: 'edit', city, venue });
    setVenueName(venue.name);
    setVenueType(venue.type || 'Wedding Hall & Convention');
    setVenueAddress(venue.address || '');
  };

  const handleSaveVenue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!venueName.trim() || !venueModal) return;
    if (venueModal.mode === 'add') {
      await onAddVenue(venueModal.city.id, {
        name: venueName.trim(),
        type: venueType.trim(),
        address: venueAddress.trim(),
      });
    } else if (venueModal.venue) {
      await onUpdateVenue(venueModal.city.id, venueModal.venue.id, {
        name: venueName.trim(),
        type: venueType.trim(),
        address: venueAddress.trim(),
      });
    }
    setVenueModal(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl font-bold text-[#1E1B4B]">
            Cities &amp; Dynamic Venue Suggestions
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Manage cities and curated venues. Selecting a city on the booking page shows only that city&apos;s venues.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddCity}
          className="btn-gold px-5 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          Add City
        </button>
      </div>

      {cities.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 text-center luxury-shadow border border-[#1E1B4B]/8 space-y-3">
          <MapPin className="w-10 h-10 text-[#4C1D95]/40 mx-auto" />
          <h3 className="font-serif text-2xl font-bold text-[#1E1B4B]">No Cities Configured</h3>
          <p className="text-sm text-[#64748B]">
            Add cities and venues to power dynamic venue suggestions in the customer booking flow.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {cities.map((city) => (
            <div
              key={city.id}
              className="bg-white rounded-3xl p-6 luxury-shadow border border-[#1E1B4B]/8 space-y-4"
            >
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#1E1B4B]/8">
                <div>
                  <h3 className="font-serif text-xl font-bold text-[#1E1B4B] flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-[#4C1D95]" />
                    {city.name}
                  </h3>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    {city.state || 'India'} · {city.venues.length} curated venues
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openAddVenue(city)}
                    className="px-3 py-1.5 rounded-xl bg-[#1E1B4B] text-[#F5B841] text-xs font-semibold inline-flex items-center gap-1 hover:bg-[#4C1D95]"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Venue
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditCity(city)}
                    aria-label={`Edit city ${city.name}`}
                    className="p-2 rounded-xl border border-[#1E1B4B]/15 text-[#1E1B4B] hover:bg-[#FAF8F5]"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeleteCity(city.id)}
                    aria-label={`Delete city ${city.name}`}
                    className="p-2 rounded-xl text-[#DC2626] bg-[#DC2626]/10 hover:bg-[#DC2626] hover:text-white transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {city.venues.length === 0 ? (
                <p className="text-xs text-[#64748B] py-4 text-center bg-[#FAF8F5] rounded-2xl">
                  No venues added for {city.name} yet. Click “Add Venue”.
                </p>
              ) : (
                <div className="space-y-2">
                  {city.venues.map((venue) => (
                    <div
                      key={venue.id}
                      className="rounded-2xl bg-[#FAF8F5] border border-[#1E1B4B]/8 p-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#1E1B4B] flex items-center gap-1.5 truncate">
                          <Building2 className="w-3.5 h-3.5 text-[#4C1D95] shrink-0" />
                          {venue.name}
                        </p>
                        <p className="text-[11px] text-[#64748B] truncate mt-0.5">
                          {venue.type || 'Venue'}
                          {venue.address ? ` · ${venue.address}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditVenue(city, venue)}
                          aria-label={`Edit venue ${venue.name}`}
                          className="p-1.5 rounded-lg text-[#4C1D95] hover:bg-white"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteVenue(city.id, venue.id)}
                          aria-label={`Delete venue ${venue.name}`}
                          className="p-1.5 rounded-lg text-[#DC2626] hover:bg-white"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {cityModal && (
        <div className="fixed inset-0 z-50 bg-[#1E1B4B]/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveCity}
            className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-xl font-bold text-[#1E1B4B]">
                {cityModal.mode === 'add' ? 'Add City' : `Edit ${cityModal.city?.name}`}
              </h3>
              <button
                type="button"
                onClick={() => setCityModal(null)}
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#FAF8F5]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E1B4B] mb-1">City Name *</label>
              <input
                type="text"
                required
                value={cityName}
                onChange={(e) => setCityName(e.target.value)}
                placeholder="e.g. Madurai"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E1B4B] mb-1">State / Region</label>
              <input
                type="text"
                value={cityState}
                onChange={(e) => setCityState(e.target.value)}
                placeholder="e.g. Tamil Nadu"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCityModal(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#64748B]"
              >
                Cancel
              </button>
              <button type="submit" className="btn-gold px-5 py-2 rounded-xl text-xs font-semibold">
                Save City
              </button>
            </div>
          </form>
        </div>
      )}

      {venueModal && (
        <div className="fixed inset-0 z-50 bg-[#1E1B4B]/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveVenue}
            className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-xl font-bold text-[#1E1B4B]">
                {venueModal.mode === 'add'
                  ? `Add Venue in ${venueModal.city.name}`
                  : `Edit Venue in ${venueModal.city.name}`}
              </h3>
              <button
                type="button"
                onClick={() => setVenueModal(null)}
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#FAF8F5]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E1B4B] mb-1">Venue Name *</label>
              <input
                type="text"
                required
                value={venueName}
                onChange={(e) => setVenueName(e.target.value)}
                placeholder="e.g. ITC Grand Chola"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E1B4B] mb-1">Venue Type</label>
              <input
                type="text"
                value={venueType}
                onChange={(e) => setVenueType(e.target.value)}
                placeholder="e.g. Luxury Hotel & Convention"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E1B4B] mb-1">Area / Address</label>
              <input
                type="text"
                value={venueAddress}
                onChange={(e) => setVenueAddress(e.target.value)}
                placeholder="e.g. Guindy, Chennai"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setVenueModal(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#64748B]"
              >
                Cancel
              </button>
              <button type="submit" className="btn-gold px-5 py-2 rounded-xl text-xs font-semibold">
                Save Venue
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
