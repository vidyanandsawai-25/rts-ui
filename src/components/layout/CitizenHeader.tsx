'use client';

import { useTransition, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { User, Landmark, BookOpen } from 'lucide-react';

import { LanguageSelector } from '@/components/common/LanguageSelector';
import { UserProfileDropdown, Drawer } from '@/components/common';
import ApplicationAndTrackingDrawer from '@/components/modules/rts/citizen/ApplicationAndTrackingDrawer';
import { CitizenHowToApplyModal } from '@/components/modules/rts/citizen/CitizenHowToApplyModal';
import {
  logoutCitizenAction,
  switchCitizenPropertyAction,
} from '@/app/[locale]/service/login/actions';
import { type CitizenProfile } from '@/types/rts-citizen.types';
import type { CitizenProperty } from '@/lib/api/citizen-property.service';
import type { UlbMaster } from '@/types/master.types';

/** Matching landing page theme deep navy (#0a3275) */
const HEADER_BG = '#0a3275';

interface CitizenHeaderProps {
  profile?: CitizenProfile;
  properties?: CitizenProperty[];
  locale?: string;
  ulbData?: UlbMaster;
}

export function CitizenHeader({
  profile,
  properties = [],
  locale: propLocale,
  ulbData,
}: CitizenHeaderProps) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [isPropertiesDrawerOpen, setIsPropertiesDrawerOpen] = useState(false);
  const currentLocale = useLocale();
  const t = useTranslations('rts.citizenHeader');
  const activeLocale = currentLocale || propLocale || 'mr';
  const mobile = profile?.mobile;

  const handleSwitchProperty = (ownerId: number) => {
    startTransition(async () => {
      const res = await switchCitizenPropertyAction(ownerId);
      if (res.success) {
        setIsPropertiesDrawerOpen(false);
        window.location.href = `/${activeLocale}/service/dashboard`;
      } else {
        alert(res.error || t('switchPropertyError'));
      }
    });
  };

  const getUlbName = () => {
    if (activeLocale === 'mr') {
      return ulbData?.ulbNameLocal || ulbData?.ulbName || 'महानगरपालिका';
    }
    if (activeLocale === 'hi') {
      return ulbData?.ulbNameLocal || ulbData?.ulbName || 'नगर निगम';
    }
    return ulbData?.ulbName || ulbData?.ulbNameLocal || 'Municipal Corporation';
  };

  const getUlbLocalName = () => {
    if (activeLocale === 'en') {
      return ulbData?.ulbNameLocal || '';
    }
    return ulbData?.ulbName || '';
  };

  const handleLogout = () => {
    startTransition(async () => {
      await logoutCitizenAction();
      router.push(`/${activeLocale}/service`);
      router.refresh();
    });
  };

  const ulbName = getUlbName();
  const ulbLocalName = getUlbLocalName();
  return (
    <>
      <header className="fixed inset-x-0 top-0 z-50 overflow-visible">
        {/* ── Same exact height & bg as admin Header ── */}
        <div
          className="relative h-16 sm:h-20 w-full overflow-visible shadow-2xl border-b border-white/10"
          style={{ backgroundColor: HEADER_BG }}
        >
          {/* ── Content row ── */}
          <div className="relative flex h-full w-full items-center justify-between gap-3 overflow-visible px-3 sm:px-4 md:px-6">
            {/* LEFT: Logo + Name (same pattern as admin) */}
            <Link
              href={mobile ? `/${activeLocale}/service/dashboard` : `/${activeLocale}/service`}
              className="flex min-w-0 flex-1 items-center gap-3 md:gap-4 self-center hover:opacity-90 transition-opacity cursor-pointer"
            >
              {/* Logo — same sizing as admin (h-10 w-10 mobile, h-14 w-14 md+) */}
              <div className="relative flex h-9 w-9 sm:h-10 sm:w-10 md:h-14 md:w-14 shrink-0 items-center justify-center">
                <div className="absolute inset-0 rounded-full bg-white/30 blur-xl opacity-70" />
                <div className="relative h-full w-full overflow-hidden rounded-full bg-white ring-2 ring-white/40 shadow-xl">
                  {ulbData?.ulbLogo ? (
                    <Image
                      src={ulbData.ulbLogo}
                      alt={ulbName || t('logoAlt')}
                      width={56}
                      height={56}
                      className="h-full w-full object-contain"
                      priority
                      unoptimized
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-blue-600 to-purple-600 text-white font-bold text-xs leading-tight px-1">
                      {ulbName.slice(0, 2).toUpperCase() || 'RTS'}
                    </div>
                  )}
                </div>
              </div>

              {/* Name block — same as admin */}
              <div className="min-w-0 leading-tight">
                {ulbName && (
                  <h1
                    className="text-sm sm:text-base md:text-2xl font-extrabold text-white
                    whitespace-normal line-clamp-2 sm:line-clamp-1 md:truncate"
                    style={{
                      fontFamily: 'Georgia, "Times New Roman", serif',
                      letterSpacing: '0.5px',
                    }}
                  >
                    {ulbName}
                  </h1>
                )}

                {/* Local name (non-English) */}
                {ulbLocalName && (
                  <p className="mt-0.5 truncate text-[10px] sm:text-xs text-blue-100/90 font-medium">
                    {ulbLocalName}
                  </p>
                )}

                {/* Portal subtitle — hidden on very small mobile */}
                <p className="hidden sm:flex mt-0.5 flex-wrap gap-1 text-[10px] sm:text-xs md:text-sm text-gray-200">
                  <span>{t('act')}</span>
                  <span className="text-yellow-400">|</span>
                  <span className="font-medium text-yellow-300">{t('citizenPortal')}</span>
                </p>
              </div>
            </Link>

            {/* RIGHT: Language + Auth */}
            <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
              <button
                type="button"
                aria-haspopup="dialog"
                aria-label={t('howToApply')}
                onClick={() => setGuideOpen(true)}
                className="flex h-7 w-9 items-center justify-center gap-2 sm:h-auto sm:w-auto sm:px-3 sm:py-1.5 bg-white/15 hover:bg-white/25 text-white border border-white/30 text-[10px] sm:text-sm font-semibold rounded-lg shadow-sm transition-colors cursor-pointer whitespace-nowrap"
              >
                <BookOpen className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">{t('howToApply')}</span>
              </button>
              {/* Language Selector */}
              <LanguageSelector />

              {/* Auth */}
              {mobile ? (
                <UserProfileDropdown
                  profile={profile!}
                  activeLocale={activeLocale}
                  onLogout={handleLogout}
                  onOpenApplications={() => setIsDrawerOpen(true)}
                  hasMultipleProperties={properties.length >= 1}
                  onOpenProperties={() => setIsPropertiesDrawerOpen(true)}
                />
              ) : (
                <button
                  onClick={() => router.push(`/${activeLocale}/service/login`)}
                  aria-label={t('login')}
                  className="flex h-7 w-9 items-center justify-center gap-1.5 sm:h-auto sm:w-auto sm:px-4 sm:py-2 bg-white/15 hover:bg-white/25 text-white border border-white/30 text-xs sm:text-sm font-semibold rounded-lg shadow-sm transition-all cursor-pointer whitespace-nowrap"
                  type="button"
                >
                  <User className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">{t('login')}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        <ApplicationAndTrackingDrawer
          open={isDrawerOpen}
          onClose={() => setIsDrawerOpen(false)}
        />

        {/* Properties Drawer */}
        <Drawer
          open={isPropertiesDrawerOpen}
          onClose={() => setIsPropertiesDrawerOpen(false)}
          title={
            <div className="flex items-center gap-2">
              <Landmark className="w-5 h-5 text-blue-600" />
              <h3 className="text-lg font-bold text-gray-800">{t('propertiesTitle')}</h3>
            </div>
          }
          width="md"
        >
          <div className="p-4 sm:p-6 bg-slate-50 min-h-full">
            <p className="text-xs text-gray-500 font-semibold mb-4">{t('selectProperty')}</p>
            <div className="space-y-3">
              {properties.map((prop) => {
                const isSelected = profile && Number(profile.ownerId) === Number(prop.ownerId);
                return (
                  <button
                    key={prop.ownerId}
                    onClick={() => handleSwitchProperty(prop.ownerId)}
                    className={`w-full text-left p-4 rounded-xl border transition-all duration-200 cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${isSelected
                        ? 'border-blue-500 bg-blue-50/50 shadow-md ring-1 ring-blue-500'
                        : 'border-gray-200 bg-white hover:border-blue-300 hover:shadow-md'
                      }`}
                    type="button"
                  >
                    <div className="space-y-1">
                      <p className="text-sm font-extrabold text-gray-800">
                        {prop.ownerNameMarathi || t('holderFallback')}
                      </p>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500 font-semibold">
                        <span className="flex items-center gap-1">
                          <span className="font-bold text-gray-400">{t('upicId')}</span>
                          <span className="text-gray-700">{prop.upicNo}</span>
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="font-bold text-gray-400">{t('propertyNumber')}</span>
                          <span className="text-gray-700">{prop.propertyNo}</span>
                        </span>
                      </div>
                      {prop.propertyDescription && (
                        <p className="text-[11px] text-gray-400 truncate max-w-sm">
                          {prop.propertyDescription}
                        </p>
                      )}
                    </div>
                    {isSelected && (
                      <span className="shrink-0 inline-flex items-center justify-center bg-blue-600 text-white text-[10px] font-extrabold px-2.5 py-1 rounded-full uppercase tracking-wider shadow-sm">
                        {t('active')}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </Drawer>
      </header>
      <CitizenHowToApplyModal open={guideOpen} onClose={() => setGuideOpen(false)} />
    </>
  );
}
