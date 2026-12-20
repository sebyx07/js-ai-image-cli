export interface ClientOptions {
  apiKey: string;
  baseUrl?: string;
  headers?: Record<string, string>;
}

export interface Model {
  model_id: string;
  display_name: string;
  model_type: string;
  provider: string;
  cost_per_generation: number;
  estimated_time_seconds: number;
  capabilities: Record<string, unknown>;
  requires_input_media: boolean;
  input_media_types: string[];
  generation_types: string[];
  usage_notes?: string;
  [key: string]: unknown;
}

export interface ModelsResponse {
  models: Model[];
  total_count: number;
}

export interface GenerateMediaRequest {
  prompt: string;
  model: string;
  generation_type?: string;
  negative_prompt?: string;
  source_media_urls?: string[] | null;
  aspect_ratio?: string;
  duration?: string;
  quality?: string | null;
  seed?: number;
  sound?: boolean;
  fixed_lens?: boolean;
}

export interface GenerateMusicRequest {
  prompt: string;
  instrumental?: boolean;
  model?: string;
}

export interface DialogueLine {
  text: string;
  voice?: string;
}

export interface GenerateDialogueRequest {
  dialogue: DialogueLine[];
  provider?: string;
  stability?: number;
  language_code?: string;
}

export interface GenerateAdCopyRequest {
  reference_ad_url: string;
  product_image_url?: string;
  product_text?: string;
  language?: string;
  variant_count?: number;
  aspect_ratio?: string;
}

export interface GenerationOutput {
  id?: string | null;
  media_type?: string | null;
  url?: string | null;
  thumbnail_url?: string | null;
  optimized_url?: string | null;
  optimization_status?: string | null;
  width?: number | null;
  height?: number | null;
  duration?: number | null;
  format?: string | null;
  file_size?: number | null;
}

export interface MusicSong {
  id?: string | number | null;
  title?: string | null;
  audio_url?: string | null;
  stream_url?: string | null;
  stream_audio_url?: string | null;
  cover_image_url?: string | null;
  duration_seconds?: number | null;
  lyrics?: string | null;
  style?: string | null;
}

export interface GenerationStatus {
  id: string | number;
  status?: string | null;
  model?: string | null;
  prompt?: string | null;
  generation_type?: string | null;
  created_at?: string | null;
  completed_at?: string | null;
  processing_time_ms?: number | null;
  credits_deducted?: number | null;
  error_message?: string | null;
  progress?: number | null;
  style?: string | null;
  title?: string | null;
  cdn_ready?: boolean | null;
  outputs?: GenerationOutput[];
  result_url?: string;
  songs?: MusicSong[];
  [key: string]: unknown;
}

export interface GenerateResponse {
  generation_id: string;
  status?: string | null;
  model?: string | null;
  estimated_cost_credits?: number | null;
  billing_mode?: string | null;
  message?: string | null;
  note?: string | null;
  estimated_time_seconds?: number | null;
  mode_note?: string | null;
  max_mode?: boolean | null;
  draft_generation_id?: string | null;
  resolution?: string | null;
  output_format?: string | null;
  billable_seconds?: number | null;
  reused?: boolean | null;
  [key: string]: unknown;
}

export interface BalanceResponse {
  credits: number;
  message?: string | null;
  purchase_url?: string | null;
  team?: Record<string, unknown> | null;
  [key: string]: unknown;
}

export interface UploadResponse {
  urls: string[];
  success: boolean;
  bucket: string;
  uploaded: number;
  message?: string | null;
  duration_seconds?: number | null;
  /** Legacy alias for the first URL. */
  url: string;
  [key: string]: unknown;
}

export interface GenerationsListParams {
  status?: string;
  model?: string;
  generation_type?: string;
}

export interface GenerationsListResponse {
  generations: GenerationStatus[];
  count: number;
  limit: number;
}
