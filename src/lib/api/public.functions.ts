import { createServerFn } from '@tanstack/react-start';
import { getRequest, setResponseHeaders } from '@tanstack/react-start/server';
import { shelter } from '~/shelter.config';
import { addDays, localDate, localParts, openNow } from '~/domain/dates';
import { makeCtx } from '~/server/context';
import { animalBySlug, floor, needs, wentHome } from '~/server/public';
import { freeSlots, requestByToken } from '~/server/requests';
import { myShifts, shiftsBetween } from '~/server/shifts';

const PRIVATE = new Headers({ 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex' });

export const getHome = createServerFn({ method: 'GET' }).handler(async () => {
  const ctx = makeCtx(getRequest());
  const now = localParts(ctx.now);
  const today = now.date;
  const animals = await floor(ctx);
  const [list, home, shifts] = [
    await needs(ctx),
    await wentHome(ctx, 4),
    shelter.parts.volunteer ? await shiftsBetween(ctx, today, addDays(today, 7)) : []
  ];
  return {
    animals,
    needs: list,
    home,
    open: openNow(ctx.now),
    today,
    shifts: shifts.filter((shift) => !shift.cancelled && shift.taken < shift.places && `${shift.date}T${shift.start}` > `${now.date}T${now.time}`)
  };
});

export const getFloor = createServerFn({ method: 'GET' }).handler(async () => {
  const ctx = makeCtx(getRequest());
  return { animals: await floor(ctx), today: localDate(ctx.now) };
});

export const getAnimal = createServerFn({ method: 'GET' })
  .validator((input: { slug: string }) => ({ slug: String(input.slug) }))
  .handler(async ({ data }) => {
    const ctx = makeCtx(getRequest());
    const animal = await animalBySlug(ctx, data.slug);
    if (!animal) return null;
    const everybody = await floor(ctx);
    const at = everybody.findIndex((other) => other.id === animal.id);
    const next = everybody.filter((other) => other.status !== 'adopted' && other.id !== animal.id)[Math.max(0, at) % Math.max(1, everybody.length - 1)];
    return { animal, today: localDate(ctx.now), next: next ? { slug: next.slug, name: next.name } : null };
  });

export const getApply = createServerFn({ method: 'GET' })
  .validator((input: { slug: string }) => ({ slug: String(input.slug) }))
  .handler(async ({ data }) => {
    const ctx = makeCtx(getRequest());
    const animal = await animalBySlug(ctx, data.slug);
    if (!animal) return null;
    return { animal, slots: await freeSlots(ctx), today: localDate(ctx.now) };
  });

export const getWentHome = createServerFn({ method: 'GET' }).handler(async () => {
  const ctx = makeCtx(getRequest());
  return { animals: await wentHome(ctx), today: localDate(ctx.now) };
});

export const getVisit = createServerFn({ method: 'GET' }).handler(async () => {
  const ctx = makeCtx(getRequest());
  return { today: localDate(ctx.now), open: openNow(ctx.now), needs: await needs(ctx) };
});

export const getShifts = createServerFn({ method: 'GET' })
  .validator((input: { week: number; shift?: string }) => ({
    week: Math.min(shelter.limits.shiftWeeksAhead - 1, Math.max(0, Math.floor(Number(input.week) || 0))),
    shift: typeof input.shift === 'string' ? input.shift.slice(0, 60) : null
  }))
  .handler(async ({ data }) => {
    const ctx = makeCtx(getRequest());
    const now = localParts(ctx.now);
    const from = addDays(now.date, data.week * 7);
    const all = await shiftsBetween(ctx, now.date, addDays(now.date, shelter.limits.shiftWeeksAhead * 7));
    const open = (shift: (typeof all)[number]) => ({ ...shift, over: `${shift.date}T${shift.start}` <= `${now.date}T${now.time}` });
    return {
      today: now.date,
      from,
      week: data.week,
      shifts: all.filter((shift) => !shift.cancelled && shift.date >= from && shift.date < addDays(from, 7)).map(open),
      picked: all.map(open).find((shift) => shift.id === data.shift && !shift.over) ?? null
    };
  });

export const getRequestPage = createServerFn({ method: 'GET' })
  .validator((input: { token: string }) => ({ token: String(input.token) }))
  .handler(async ({ data }) => {
    setResponseHeaders(PRIVATE);
    const ctx = makeCtx(getRequest());
    const request = await requestByToken(ctx, data.token);
    if (!request) return null;
    return { request, slots: request.type === 'adopt' && !request.closed ? await freeSlots(ctx) : [], today: localDate(ctx.now) };
  });

export const getMyShifts = createServerFn({ method: 'GET' })
  .validator((input: { token: string }) => ({ token: String(input.token) }))
  .handler(async ({ data }) => {
    setResponseHeaders(PRIVATE);
    return myShifts(makeCtx(getRequest()), data.token);
  });
