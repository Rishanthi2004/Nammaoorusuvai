import { ExternalLink, MapPin } from 'lucide-react';

export function RestaurantMap() {
  return (
    <div className="overflow-hidden rounded-2xl border border-[#F3E6D3] bg-white">
      <div className="relative h-52 w-full bg-[#FFFBF4] sm:h-64">
        <img
          src="/src/assets/images/map_mylapore_chennai_1795857513930.jpg"
          alt="Map showing Kaveri Kitchen near Kapaleeshwarar Temple and Luz Church Road in Mylapore, Chennai"
          loading="lazy"
          className="h-full w-full object-cover object-center"
        />

        <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FFD8A8] bg-white/95 px-4 py-2.5 backdrop-blur-sm">
          <div className="flex items-center gap-2 text-xs text-[#1F2421]">
            <MapPin className="h-4 w-4 shrink-0 text-[#E85D04]" />
            <span className="font-medium">18 Sannidhi St, Mylapore, Chennai</span>
          </div>
          <a
            href="https://maps.google.com/?q=Mylapore+Chennai+Tamil+Nadu"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] hover:underline"
          >
            <span>Open in Google Maps</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
