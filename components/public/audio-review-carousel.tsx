import { AudioReviewCarouselClient } from "@/components/public/audio-review-carousel-client";
import { getPublishedAudioReviews } from "@/lib/data/audio-reviews";

export default async function AudioReviewCarousel() {
  const reviews = await getPublishedAudioReviews();
  if (reviews.length === 0) {
    return null;
  }

  return <AudioReviewCarouselClient reviews={reviews} />;
}
