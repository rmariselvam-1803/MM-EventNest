import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  Booking,
  CityRecord,
  ConcertEvent,
  ContactInquiry,
  OfficeSettings,
  ScanLogEntry,
  ServiceCustomizationRequest,
  ServiceItem,
  TicketOrder,
  TravelCustomizationRequest,
  TravelDestination,
  UserAccount,
} from '../src/types.ts';

export interface StoredUserRecord extends UserAccount {
  passwordHash: string;
}

export interface StoreSnapshot {
  services: ServiceItem[];
  destinations: TravelDestination[];
  cities: CityRecord[];
  users: StoredUserRecord[];
  customizations: TravelCustomizationRequest[];
  serviceCustomizations: ServiceCustomizationRequest[];
  concerts: ConcertEvent[];
  bookings: Booking[];
  tickets: TicketOrder[];
  inquiries: ContactInquiry[];
  scanLogs: ScanLogEntry[];
  officeSettings: OfficeSettings;
}

export interface SupabaseLoadedData {
  services?: ServiceItem[];
  destinations?: TravelDestination[];
  cities?: CityRecord[];
  users?: StoredUserRecord[];
  customizations?: TravelCustomizationRequest[];
  serviceCustomizations?: ServiceCustomizationRequest[];
  concerts?: ConcertEvent[];
  bookings?: Booking[];
  tickets?: TicketOrder[];
  inquiries?: ContactInquiry[];
  scanLogs?: ScanLogEntry[];
  officeSettings?: OfficeSettings;
}

export interface SupabaseBackendBridge {
  readonly isConfigured: boolean;
  readonly canWrite: boolean;
  readonly mode: 'supabase-full' | 'supabase-read-only' | 'local-only';
  readonly url: string | null;
  loadSnapshot(): Promise<SupabaseLoadedData>;
  persistSnapshot(snapshot: StoreSnapshot): Promise<void>;
  flush(): Promise<void>;
}

/** Syncs delete removals by pruning Postgres rows whose IDs no longer exist in state. */
async function syncTableRows<T extends { id: string }>(
  client: SupabaseClient,
  table: string,
  rows: T[],
  preserveMissing = false
): Promise<void> {
  if (rows.length > 0) {
    const { error: upsertError } = await client.from(table).upsert(rows, { onConflict: 'id' });
    if (upsertError) {
      throw new Error(`Supabase upsert on ${table} failed: ${upsertError.message}`);
    }
  }
  if (!preserveMissing) {
    const { data: existingRows, error: selectError } = await client.from(table).select('id');
    if (selectError) {
      throw new Error(`Supabase id check on ${table} failed: ${selectError.message}`);
    }
    const keepIds = new Set(rows.map((r) => String(r.id)));
    const deleteIds = (existingRows ?? [])
      .map((r: { id: string }) => String(r.id))
      .filter((id) => !keepIds.has(id));
    if (deleteIds.length > 0) {
      const { error: delError } = await client.from(table).delete().in('id', deleteIds);
      if (delError) {
        throw new Error(`Supabase delete on ${table} failed: ${delError.message}`);
      }
    }
  }
}

export function createSupabaseBackendBridge(
  env: Record<string, string | undefined> = process.env
): SupabaseBackendBridge {
  const url = (env.SUPABASE_URL || '').trim() || null;
  const serviceKey = (env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY || '').trim();
  const publishableKey = (env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY || '').trim();
  const activeKey = serviceKey || publishableKey;

  if (!url || !activeKey) {
    return {
      isConfigured: false,
      canWrite: false,
      mode: 'local-only',
      url,
      async loadSnapshot() {
        return {};
      },
      async persistSnapshot() {},
      async flush() {},
    };
  }

  const canWrite = Boolean(serviceKey);
  const mode = canWrite ? 'supabase-full' : 'supabase-read-only';
  const client = createClient(url, activeKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let syncQueue: Promise<void> = Promise.resolve();

  const loadSnapshot = async (): Promise<SupabaseLoadedData> => {
    const out: SupabaseLoadedData = {};

    const [servicesRes, destRes, concertRes, officeRes, citiesRes] = await Promise.all([
      client.from('services').select('*').order('sort_order', { ascending: true }),
      client.from('travel_destinations').select('*').order('sort_order', { ascending: true }),
      client.from('concerts').select('*').order('created_at', { ascending: false }),
      client.from('office_settings').select('*').eq('id', 1).maybeSingle(),
      client.from('cities').select('*').order('sort_order', { ascending: true }),
    ]);

    if (servicesRes.error) throw new Error(`services load: ${servicesRes.error.message}`);
    if (destRes.error) throw new Error(`travel_destinations load: ${destRes.error.message}`);
    if (concertRes.error) throw new Error(`concerts load: ${concertRes.error.message}`);
    if (officeRes.error) throw new Error(`office_settings load: ${officeRes.error.message}`);
    if (citiesRes.error) throw new Error(`cities load: ${citiesRes.error.message}`);

    if (servicesRes.data && servicesRes.data.length > 0) {
      out.services = servicesRes.data.map((row) => {
        const imgs = Array.isArray(row.images) && row.images.length > 0 ? row.images : [row.image];
        return {
          id: row.id,
          title: row.title,
          shortTitle: row.short_title,
          category: row.category,
          tagline: row.tagline,
          description: row.description,
          longDescription: row.long_description,
          image: row.image || imgs[0] || '',
          images: imgs.filter(Boolean),
          iconName: row.icon_name,
          isPerPerson: Boolean(row.is_per_person),
          startingPrice: Number(row.starting_price) || 0,
          disclaimer: row.disclaimer || undefined,
          availabilityStatus: row.availability_status || undefined,
          availabilityNote: row.availability_note || undefined,
          additionalServices: Array.isArray(row.additional_services) ? row.additional_services : [],
          plans: Array.isArray(row.plans) ? row.plans : [],
          audienceTiers: Array.isArray(row.audience_tiers) ? row.audience_tiers : undefined,
        };
      });
    }

    if (citiesRes.data && citiesRes.data.length > 0) {
      out.cities = citiesRes.data.map((row) => ({
        id: row.id,
        name: row.name,
        state: row.state || '',
        venues: Array.isArray(row.venues) ? row.venues : [],
      }));
    }

    if (destRes.data && destRes.data.length > 0) {
      out.destinations = destRes.data.map((row) => ({
        id: row.id,
        name: row.name,
        duration: row.duration,
        region: row.region,
        tagline: row.tagline,
        description: row.description,
        image: row.image,
        packages: Array.isArray(row.packages) ? row.packages : [],
      }));
    }

    if (concertRes.data) {
      out.concerts = concertRes.data.map((row) => ({
        id: row.id,
        title: row.title,
        artist: row.artist,
        genre: row.genre,
        date: row.date,
        time: row.time,
        venue: row.venue,
        city: row.city,
        image: row.image,
        description: row.description,
        isFeatured: Boolean(row.is_featured),
        tierPrices: row.tier_prices || { vip: 1500, gold: 800, regular: 499 },
        seats: Array.isArray(row.seats) ? row.seats : [],
      }));
    }

    if (officeRes.data) {
      out.officeSettings = {
        officeName: officeRes.data.office_name,
        address: officeRes.data.address,
        latitude: Number(officeRes.data.latitude),
        longitude: Number(officeRes.data.longitude),
        phone: officeRes.data.phone,
        email: officeRes.data.email,
        hours: officeRes.data.hours,
        updatedAt: officeRes.data.updated_at || new Date().toISOString(),
      };
    }

    if (canWrite) {
      const [usersRes, bookingsRes, ticketsRes, inqRes, travelCustRes, svcCustRes, scanRes] =
        await Promise.all([
          client.from('users').select('*').order('created_at', { ascending: false }),
          client.from('bookings').select('*').order('created_ts', { ascending: false }),
          client.from('ticket_orders').select('*').order('created_ts', { ascending: false }),
          client.from('contact_inquiries').select('*').order('created_ts', { ascending: false }),
          client.from('travel_customizations').select('*').order('created_ts', { ascending: false }),
          client.from('service_customizations').select('*').order('created_ts', { ascending: false }),
          client.from('scan_logs').select('*').order('created_ts', { ascending: false }),
        ]);

      if (usersRes.error) throw new Error(`users load: ${usersRes.error.message}`);
      if (bookingsRes.error) throw new Error(`bookings load: ${bookingsRes.error.message}`);
      if (ticketsRes.error) throw new Error(`ticket_orders load: ${ticketsRes.error.message}`);
      if (inqRes.error) throw new Error(`contact_inquiries load: ${inqRes.error.message}`);
      if (travelCustRes.error) throw new Error(`travel_customizations load: ${travelCustRes.error.message}`);
      if (svcCustRes.error) throw new Error(`service_customizations load: ${svcCustRes.error.message}`);
      if (scanRes.error) throw new Error(`scan_logs load: ${scanRes.error.message}`);

      out.users = (usersRes.data ?? []).map((row) => ({
        id: row.id,
        name: row.name,
        email: row.email,
        phone: row.phone || '',
        passwordHash: row.password_hash,
        createdAt: row.created_at || new Date().toISOString(),
      }));

      out.bookings = (bookingsRes.data ?? []).map((row) => ({
        id: row.id,
        userId: row.user_id || undefined,
        serviceId: row.service_id,
        serviceTitle: row.service_title,
        planId: row.plan_id,
        planName: row.plan_name,
        eventDate: row.event_date,
        city: row.city,
        venue: row.venue,
        guestCount: Number(row.guest_count) || 1,
        customerName: row.customer_name,
        customerEmail: row.customer_email,
        customerPhone: row.customer_phone,
        notes: row.notes || undefined,
        selectedAddons: Array.isArray(row.selected_addons) ? row.selected_addons : undefined,
        additionalCharges:
          row.additional_charges !== null && row.additional_charges !== undefined
            ? Number(row.additional_charges)
            : undefined,
        eventType: row.event_type || undefined,
        coverageDuration: row.coverage_duration || undefined,
        totalAmount: Number(row.total_amount) || 0,
        advanceAmount: Number(row.advance_amount) || 0,
        status: row.status,
        checkedIn: Boolean(row.checked_in),
        checkedInAt: row.checked_in_at || undefined,
        createdAt: row.created_at,
      }));

      out.tickets = (ticketsRes.data ?? []).map((row) => ({
        id: row.id,
        userId: row.user_id || undefined,
        ticketCode: row.ticket_code,
        concertId: row.concert_id,
        concertTitle: row.concert_title,
        artist: row.artist,
        concertDate: row.concert_date,
        concertTime: row.concert_time,
        venue: row.venue,
        city: row.city,
        image: row.image,
        seatIds: Array.isArray(row.seat_ids) ? row.seat_ids : [],
        zones: Array.isArray(row.zones) ? row.zones : [],
        holderName: row.holder_name,
        holderEmail: row.holder_email,
        paymentMethod: row.payment_method,
        totalPaid: Number(row.total_paid) || 0,
        purchasedAt: row.purchased_at,
        scanned: Boolean(row.scanned),
        scannedAt: row.scanned_at || undefined,
      }));

      out.inquiries = (inqRes.data ?? []).map((row) => ({
        id: row.id,
        name: row.name,
        email: row.email,
        phone: row.phone || '',
        topic: row.topic,
        message: row.message,
        status: row.status,
        createdAt: row.created_at,
      }));

      out.customizations = (travelCustRes.data ?? []).map((row) => ({
        id: row.id,
        userId: row.user_id || undefined,
        destinationId: row.destination_id,
        destinationName: row.destination_name,
        packageId: row.package_id,
        packageName: row.package_name,
        basePackagePrice: Number(row.base_package_price) || 0,
        travellers: Number(row.travellers) || 1,
        accommodation: row.accommodation,
        transportation: row.transportation,
        additionalSightseeing: row.additional_sightseeing || '',
        preferredDate: row.preferred_date,
        customerName: row.customer_name,
        customerEmail: row.customer_email,
        customerPhone: row.customer_phone || '',
        notes: row.notes || undefined,
        estimatedPrice:
          row.estimated_price !== null && row.estimated_price !== undefined
            ? Number(row.estimated_price)
            : null,
        requiresAdminApproval: Boolean(row.requires_admin_approval),
        quotedPrice:
          row.quoted_price !== null && row.quoted_price !== undefined
            ? Number(row.quoted_price)
            : undefined,
        adminNote: row.admin_note || undefined,
        status: row.status,
        createdAt: row.created_at,
      }));

      out.serviceCustomizations = (svcCustRes.data ?? []).map((row) => ({
        id: row.id,
        userId: row.user_id || undefined,
        serviceId: row.service_id,
        serviceTitle: row.service_title,
        planId: row.plan_id,
        planName: row.plan_name,
        basePackagePrice: Number(row.base_package_price) || 0,
        eventDate: row.event_date,
        location: row.location,
        expectedGuests: Number(row.expected_guests) || 1,
        eventType: row.event_type || undefined,
        coverageDuration: row.coverage_duration || undefined,
        requestedArtistOrDirector: row.requested_artist_or_director || undefined,
        selectedAddons: Array.isArray(row.selected_addons) ? row.selected_addons : [],
        additionalChargesTotal: Number(row.additional_charges_total) || 0,
        customNotes: row.custom_notes || '',
        estimatedPrice:
          row.estimated_price !== null && row.estimated_price !== undefined
            ? Number(row.estimated_price)
            : null,
        requiresAdminApproval: Boolean(row.requires_admin_approval),
        quotedPrice:
          row.quoted_price !== null && row.quoted_price !== undefined
            ? Number(row.quoted_price)
            : undefined,
        adminNote: row.admin_note || undefined,
        customerName: row.customer_name,
        customerEmail: row.customer_email,
        customerPhone: row.customer_phone || '',
        status: row.status,
        createdAt: row.created_at,
      }));

      out.scanLogs = (scanRes.data ?? []).map((row) => ({
        id: row.id,
        ticketCode: row.ticket_code,
        passKind: row.pass_kind || undefined,
        status: row.status,
        holderName: row.holder_name || undefined,
        concertTitle: row.concert_title || undefined,
        seats: row.seats || undefined,
        timestamp: row.timestamp,
      }));
    }

    return out;
  };

  const persistSnapshot = (snapshot: StoreSnapshot): Promise<void> => {
    if (!canWrite) return Promise.resolve();
    const task = async () => {
      await syncTableRows(
        client,
        'services',
        snapshot.services.map((s, idx) => ({
          id: s.id,
          sort_order: idx,
          title: s.title,
          short_title: s.shortTitle,
          category: s.category,
          tagline: s.tagline,
          description: s.description,
          long_description: s.longDescription,
          image: s.image,
          images: s.images ?? [s.image].filter(Boolean),
          icon_name: s.iconName,
          is_per_person: Boolean(s.isPerPerson),
          starting_price: s.startingPrice,
          disclaimer: s.disclaimer ?? null,
          availability_status: s.availabilityStatus ?? null,
          availability_note: s.availabilityNote ?? null,
          additional_services: s.additionalServices ?? [],
          plans: s.plans,
          audience_tiers: s.audienceTiers ?? null,
          updated_at: new Date().toISOString(),
        }))
      );

      await syncTableRows(
        client,
        'travel_destinations',
        snapshot.destinations.map((d, idx) => ({
          id: d.id,
          sort_order: idx,
          name: d.name,
          duration: d.duration,
          region: d.region,
          tagline: d.tagline,
          description: d.description,
          image: d.image,
          packages: d.packages,
          updated_at: new Date().toISOString(),
        }))
      );

      await syncTableRows(
        client,
        'cities',
        snapshot.cities.map((c, idx) => ({
          id: c.id,
          sort_order: idx,
          name: c.name,
          state: c.state,
          venues: c.venues,
          updated_at: new Date().toISOString(),
        }))
      );

      await syncTableRows(
        client,
        'users',
        snapshot.users.map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          phone: u.phone,
          password_hash: u.passwordHash,
          created_at: u.createdAt,
        }))
      );

      await syncTableRows(
        client,
        'concerts',
        snapshot.concerts.map((c) => ({
          id: c.id,
          title: c.title,
          artist: c.artist,
          genre: c.genre,
          date: c.date,
          time: c.time,
          venue: c.venue,
          city: c.city,
          image: c.image,
          description: c.description,
          is_featured: Boolean(c.isFeatured),
          tier_prices: c.tierPrices,
          seats: c.seats,
        }))
      );

      await syncTableRows(
        client,
        'bookings',
        snapshot.bookings.map((b) => ({
          id: b.id,
          user_id: b.userId ?? null,
          service_id: b.serviceId,
          service_title: b.serviceTitle,
          plan_id: b.planId,
          plan_name: b.planName,
          event_date: b.eventDate,
          city: b.city,
          venue: b.venue,
          guest_count: b.guestCount,
          customer_name: b.customerName,
          customer_email: b.customerEmail,
          customer_phone: b.customerPhone,
          notes: b.notes ?? null,
          selected_addons: b.selectedAddons ?? null,
          additional_charges: b.additionalCharges ?? null,
          event_type: b.eventType ?? null,
          coverage_duration: b.coverageDuration ?? null,
          total_amount: b.totalAmount,
          advance_amount: b.advanceAmount,
          status: b.status,
          checked_in: Boolean(b.checkedIn),
          checked_in_at: b.checkedInAt ?? null,
          created_at: b.createdAt,
        }))
      );

      await syncTableRows(
        client,
        'ticket_orders',
        snapshot.tickets.map((t) => ({
          id: t.id,
          user_id: t.userId ?? null,
          ticket_code: t.ticketCode,
          concert_id: t.concertId,
          concert_title: t.concertTitle,
          artist: t.artist,
          concert_date: t.concertDate,
          concert_time: t.concertTime,
          venue: t.venue,
          city: t.city,
          image: t.image,
          seat_ids: t.seatIds,
          zones: t.zones,
          holder_name: t.holderName,
          holder_email: t.holderEmail,
          payment_method: t.paymentMethod,
          total_paid: t.totalPaid,
          purchased_at: t.purchasedAt,
          scanned: Boolean(t.scanned),
          scanned_at: t.scannedAt ?? null,
        }))
      );

      await syncTableRows(
        client,
        'contact_inquiries',
        snapshot.inquiries.map((inq) => ({
          id: inq.id,
          name: inq.name,
          email: inq.email,
          phone: inq.phone,
          topic: inq.topic,
          message: inq.message,
          status: inq.status,
          created_at: inq.createdAt,
        }))
      );

      await syncTableRows(
        client,
        'travel_customizations',
        snapshot.customizations.map((c) => ({
          id: c.id,
          user_id: c.userId ?? null,
          destination_id: c.destinationId,
          destination_name: c.destinationName,
          package_id: c.packageId,
          package_name: c.packageName,
          base_package_price: c.basePackagePrice,
          travellers: c.travellers,
          accommodation: c.accommodation,
          transportation: c.transportation,
          additional_sightseeing: c.additionalSightseeing,
          preferred_date: c.preferredDate,
          customer_name: c.customerName,
          customer_email: c.customerEmail,
          customer_phone: c.customerPhone,
          notes: c.notes ?? null,
          estimated_price: c.estimatedPrice,
          requires_admin_approval: c.requiresAdminApproval,
          quoted_price: c.quotedPrice ?? null,
          admin_note: c.adminNote ?? null,
          status: c.status,
          created_at: c.createdAt,
        }))
      );

      await syncTableRows(
        client,
        'service_customizations',
        snapshot.serviceCustomizations.map((c) => ({
          id: c.id,
          user_id: c.userId ?? null,
          service_id: c.serviceId,
          service_title: c.serviceTitle,
          plan_id: c.planId,
          plan_name: c.planName,
          base_package_price: c.basePackagePrice,
          event_date: c.eventDate,
          location: c.location,
          expected_guests: c.expectedGuests,
          event_type: c.eventType ?? null,
          coverage_duration: c.coverageDuration ?? null,
          requested_artist_or_director: c.requestedArtistOrDirector ?? null,
          selected_addons: c.selectedAddons,
          additional_charges_total: c.additionalChargesTotal,
          custom_notes: c.customNotes,
          estimated_price: c.estimatedPrice,
          requires_admin_approval: c.requiresAdminApproval,
          quoted_price: c.quotedPrice ?? null,
          admin_note: c.adminNote ?? null,
          customer_name: c.customerName,
          customer_email: c.customerEmail,
          customer_phone: c.customerPhone,
          status: c.status,
          created_at: c.createdAt,
        }))
      );

      await syncTableRows(
        client,
        'scan_logs',
        snapshot.scanLogs.map((l) => ({
          id: l.id,
          ticket_code: l.ticketCode,
          pass_kind: l.passKind ?? null,
          status: l.status,
          holder_name: l.holderName ?? null,
          concert_title: l.concertTitle ?? null,
          seats: l.seats ?? null,
          timestamp: l.timestamp,
        }))
      );

      const { error: officeErr } = await client.from('office_settings').upsert(
        {
          id: 1,
          office_name: snapshot.officeSettings.officeName,
          address: snapshot.officeSettings.address,
          latitude: snapshot.officeSettings.latitude,
          longitude: snapshot.officeSettings.longitude,
          phone: snapshot.officeSettings.phone,
          email: snapshot.officeSettings.email,
          hours: snapshot.officeSettings.hours,
          updated_at: snapshot.officeSettings.updatedAt || new Date().toISOString(),
        },
        { onConflict: 'id' }
      );
      if (officeErr) {
        throw new Error(`Supabase upsert on office_settings failed: ${officeErr.message}`);
      }
    };

    syncQueue = syncQueue.then(task, task);
    return syncQueue;
  };

  return {
    isConfigured: true,
    canWrite,
    mode,
    url,
    loadSnapshot,
    persistSnapshot,
    async flush() {
      await syncQueue;
    },
  };
}
