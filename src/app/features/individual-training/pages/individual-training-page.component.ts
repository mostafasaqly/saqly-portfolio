import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import {
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
  FormControl,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { finalize, timeout } from 'rxjs';

import { SectionHeadingComponent } from '../../../shared/components/section-heading/section-heading.component';
import { TiltCardDirective } from '../../../shared/directives/tilt-card.directive';
import { TPipe } from '../../../shared/pipes/t.pipe';
import { mountStage } from '../../../shared/three/mount-stage';
import { supportsWebGL } from '../../../shared/three/webgl-support';
import { realEmailValidator } from '../../../shared/validators/no-disposable-email.validator';
import {
  isBotSubmission,
  noGibberishValidator,
} from '../../../shared/validators/no-gibberish.validator';
import { ThemeService } from '../../../core/services/theme.service';
import { TranslationService } from '../../../core/services/translation.service';
import { environment } from '../../../../environments/environment';
import type { Book, BookshelfScene } from './bookshelf-scene';

interface TrackCourse {
  title: string;
  url: string;
  hours: number;
  desc?: string;
}

interface IndividualTrack {
  id: string;
  // Sent to the backend as the `course` field so registrations can be matched.
  name: string;
  trackKey: string;
  price: number;
  priceUsd: number;
  courses: TrackCourse[];
  featured?: boolean;
  // Which sheet/product the Apps Script should route this enrollment to.
  productType?: string;
}

type SubmissionState = 'idle' | 'submitting' | 'success' | 'error';

@Component({
  selector: 'app-individual-training-page',
  standalone: true,
  imports: [
    DecimalPipe,
    ReactiveFormsModule,
    RouterLink,
    SectionHeadingComponent,
    TiltCardDirective,
    TPipe,
  ],
  templateUrl: './individual-training-page.component.html',
  styleUrl: './individual-training-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IndividualTrainingPageComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly http = inject(HttpClient);
  private readonly translationService = inject(TranslationService);
  private readonly themeService = inject(ThemeService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly scene = signal<BookshelfScene | null>(null);

  readonly dir = this.translationService.dir;
  readonly webgl = supportsWebGL();
  readonly instapayUrl = environment.instapayUrl;

  readonly submissionState = signal<SubmissionState>('idle');
  readonly serverError = signal<string | null>(null);
  readonly selectedTrack = signal<IndividualTrack | null>(null);

  // Coupon temporarily disabled — uncomment to re-enable.
  // private readonly couponCode = 'SAQLY200';
  // private readonly couponPriceEgp = 200;
  // private readonly couponPriceUsd = 5;
  readonly couponApplied = signal(false);
  readonly couponError = signal<string | null>(null);

  readonly tracks: IndividualTrack[] = [
    {
      id: 'programming',
      name: 'Programming Track',
      trackKey: 'courses.packages.programming',
      price: 200,
      priceUsd: 10,
      courses: [
        {
          title: 'Introduction to Programming',
          url: 'https://www.udemy.com/course/introduction-to-programming-v/?referralCode=CEC58167F8715CFCA769',
          hours: 8,
        },
        {
          title: 'C++ Programming',
          url: 'https://www.udemy.com/course/programming-with-c-syntax-oop-data-structure/?referralCode=434A64158C0C5F69C02F',
          hours: 9,
        },
      ],
    },
    {
      id: 'frontend',
      name: 'Frontend Track',
      trackKey: 'courses.packages.frontend',
      price: 200,
      priceUsd: 10,
      courses: [
        {
          title: 'Full Frontend Course (Arabic) | From Zero to Angular',
          url: 'https://www.udemy.com/course/full-frontend-course-arabic-from-zero-to-angular/?referralCode=E87CA0005A426015E2F8',
          hours: 84,
        },
        {
          title: 'Build Web & Mobile Apps with Angular & Capacitor (Arabic)',
          url: 'https://www.udemy.com/course/build-web-mobile-apps-with-angular-capacitor/?referralCode=604B8A5B2FFE51DC2B3F',
          hours: 1,
        },
      ],
    },
    {
      id: 'ai',
      name: 'AI & Automation Track',
      trackKey: 'courses.packages.ai',
      price: 200,
      priceUsd: 10,
      courses: [
        {
          title: 'Introduction to Programming',
          url: 'https://www.udemy.com/course/introduction-to-programming-v/?referralCode=CEC58167F8715CFCA769',
          hours: 8,
        },
        {
          title: 'Launch Your Digital Product Without a Developer (AI-Powered)',
          url: 'https://www.udemy.com/course/ucksuhsa/?referralCode=0CE8C0B5D0CB64DF7C',
          hours: 5,
        },
        {
          title: 'n8n in Arabic: Automate Tasks and Connect Apps Without Coding',
          url: 'https://www.udemy.com/course/n8n-kbrx/?referralCode=BE7080CDEF876324FF3E',
          hours: 6,
        },
      ],
    },
    {
      id: 'content',
      name: 'Content Creation Track',
      trackKey: 'courses.packages.content',
      price: 200,
      priceUsd: 10,
      courses: [
        {
          title: 'Comprehensive Content Design Diploma (Free Tools)',
          url: 'https://www.udemy.com/course/saqlycourses/?referralCode=CE04B4507B472DC84F24',
          hours: 5,
        },
        {
          title: 'Launch Your Online Course Step by Step',
          url: 'https://www.udemy.com/course/create-online-course-free-tools/?referralCode=1E1177A1D242694E90D0',
          hours: 5,
        },
        {
          title: 'Design Tools',
          url: 'https://www.udemy.com/course/videoscribe-movavi-video-editor-active-presenter/?referralCode=E13829849B1930DDA7BF',
          hours: 2,
        },
      ],
    },
    {
      id: 'bundle',
      name: 'Full Bundle — All 8 Courses',
      trackKey: 'courses.packages.bundle',
      price: 2000,
      priceUsd: 40,
      featured: true,
      courses: [
        {
          title: 'Introduction To Programming',
          url: 'https://www.udemy.com/course/introduction-to-programming-v/?referralCode=CEC58167F8715CFCA769',
          hours: 8,
        },
        {
          title: 'Learn C++ from scratch | كورس برمجه متكامل سى بلس بلس',
          url: 'https://www.udemy.com/course/programming-with-c-syntax-oop-data-structure/?referralCode=434A64158C0C5F69C02F',
          hours: 9,
        },
        {
          title: 'Full Frontend Course (Arabic) | From Zero to Angular',
          url: 'https://www.udemy.com/course/full-frontend-course-arabic-from-zero-to-angular/?referralCode=E87CA0005A426015E2F8',
          hours: 84,
        },
        {
          title: 'Build Web & Mobile Apps with Angular & Capacitor - in Arabic',
          url: 'https://www.udemy.com/course/build-web-mobile-apps-with-angular-capacitor/?referralCode=604B8A5B2FFE51DC2B3F',
          hours: 1,
        },
        {
          title: 'أطلق مشروعك الرقمي بدون مطور: منتج حقيقي بالذكاء الاصطناعي',
          url: 'https://www.udemy.com/course/ucksuhsa/?referralCode=0CE8C0B5D0CB64DF7C',
          hours: 5,
        },
        {
          title: 'بالعربي: أتمتة المهام وربط التطبيقات بدون برمجة n8n',
          url: 'https://www.udemy.com/course/n8n-kbrx/?referralCode=BE7080CDEF876324FF3E',
          hours: 6,
        },
        {
          title: 'دبلومة تصميم المحتوى الشاملة – ببرامج مجانيه',
          url: 'https://www.udemy.com/course/saqlycourses/?referralCode=CE04B4507B472DC84F24',
          hours: 5,
        },
        {
          title: 'أطلق كورسك الرقمي خطوة بخطوة | دليل صناعة الكورسات التعليمية',
          url: 'https://www.udemy.com/course/create-online-course-free-tools/?referralCode=1E1177A1D242694E90D0',
          hours: 5,
        },
      ],
    },
  ];

  readonly jsEverywhereTrack: IndividualTrack = {
    id: 'js-everywhere',
    name: 'JavaScript Everywhere',
    trackKey: 'individual.jsEverywhere',
    price: 1000,
    priceUsd: 50,
    productType: 'js-everywhere',
    courses: [
      {
        title: 'JS/TS Foundations + Web Basics',
        url: '#',
        hours: 0,
        desc: 'Core JavaScript, ES6+, async, TypeScript, Git — plus HTML/CSS/DOM refreshers. Project: Task Manager App.',
      },
      {
        title: 'Full-Stack Web Application',
        url: '#',
        hours: 0,
        desc: 'React front-end, Express/Node back-end, auth, databases, deployment. Capstone: a live, deployed course platform.',
      },
      {
        title: 'Mobile Development (React Native)',
        url: '#',
        hours: 0,
        desc: 'Same backend, new screen. Navigation, forms, local storage, auth, and a packaged Android app.',
      },
      {
        title: 'Desktop Applications (Electron)',
        url: '#',
        hours: 0,
        desc: 'Turn the web skillset into an installable desktop app with file system access and a local database.',
      },
      {
        title: 'Chrome Extension',
        url: '#',
        hours: 0,
        desc: 'Manifest, content & background scripts, extension storage. Project: an AI-powered article summarizer.',
      },
      {
        title: 'Automation',
        url: '#',
        hours: 0,
        desc: 'Node.js scripts, scheduled cron jobs, email automation, Google Apps Script. Project: an automated registration system.',
      },
      {
        title: 'AI Application',
        url: '#',
        hours: 0,
        desc: 'LLM APIs, prompt engineering, structured outputs, embeddings, RAG, agents, MCP servers. Project: an AI assistant that answers student questions.',
      },
    ],
  };

  private readonly books = computed<Book[]>(() => {
    const t = (key: string) => this.translationService.t(key);
    const longest = Math.max(...this.tracks.map((track) => this.totalHours(track)));
    return [
      ...this.tracks.map((track) => ({
        id: track.id,
        // The bundle name goes on after a dash; the first part fits a spine.
        title: t(track.trackKey + '.name').split(' — ')[0],
        length: `${this.totalHours(track)} ${t('individual.hours')}`,
        weight: this.totalHours(track) / longest,
      })),
      {
        id: this.jsEverywhereTrack.id,
        title: t('individual.jsEverywhere.name'),
        length: t('individual.jsEverywhere.duration'),
        weight: 0.6,
      },
    ];
  });

  constructor() {
    afterNextRender(() => {
      const canvas = this.canvas()?.nativeElement;
      if (canvas) {
        void this.loadScene(canvas);
      }
    });
    effect(() => this.scene()?.setTheme(this.themeService.isDark()));
    effect(() => this.scene()?.setBooks(this.books()));
  }

  private loadScene(canvas: HTMLCanvasElement): Promise<void> {
    return mountStage(canvas, this.scene, this.destroyRef, async (reducedMotion) => {
      const { BookshelfScene } = await import('./bookshelf-scene');
      return () =>
        new BookshelfScene(canvas, {
          books: this.books(),
          dark: this.themeService.isDark(),
          reducedMotion,
          onPick: (id) =>
            document.getElementById(`track-${id}`)?.scrollIntoView({
              behavior: reducedMotion ? 'auto' : 'smooth',
              block: 'start',
            }),
        });
    });
  }

  readonly form = this.fb.group({
    fullName: this.fb.control('', [
      Validators.required,
      Validators.minLength(2),
      Validators.maxLength(80),
      noGibberishValidator,
    ]),
    email: this.fb.control('', [
      Validators.required,
      Validators.email,
      realEmailValidator,
      Validators.maxLength(120),
    ]),
    phone: this.fb.control('', [
      Validators.required,
      Validators.minLength(6),
      Validators.maxLength(20),
      Validators.pattern(/^[0-9+\-\s()]+$/),
    ]),
    paymentRef: this.fb.control('', [
      Validators.required,
      Validators.minLength(4),
      Validators.maxLength(60),
    ]),
    coupon: this.fb.control(''),
    // Honeypot: hidden from people, filled in by bots.
    website: this.fb.control(''),
  });

  private formOpenedAt = Date.now();

  get fullNameControl(): FormControl<string> { return this.form.controls.fullName; }
  get emailControl(): FormControl<string> { return this.form.controls.email; }
  get phoneControl(): FormControl<string> { return this.form.controls.phone; }
  get paymentRefControl(): FormControl<string> { return this.form.controls.paymentRef; }
  get couponControl(): FormControl<string> { return this.form.controls.coupon; }

  totalHours(track: IndividualTrack): number {
    return track.courses.reduce((sum, c) => sum + c.hours, 0);
  }

  /** Whether the discount coupon is allowed for the given track. */
  couponEligible(track: IndividualTrack): boolean {
    return track.id !== 'bundle';
  }

  /** Effective EGP price — coupon disabled, always returns track price. */
  effectivePrice(track: IndividualTrack): number {
    return track.price;
  }

  /** Effective USD price — coupon disabled, always returns track price. */
  effectivePriceUsd(track: IndividualTrack): number {
    return track.priceUsd;
  }

  applyCoupon(): void {
    const track = this.selectedTrack();
    if (!track) {
      return;
    }

    // Coupon temporarily disabled.
    this.couponApplied.set(false);
    this.couponError.set('individual.coupon.invalid');
  }

  removeCoupon(): void {
    this.couponApplied.set(false);
    this.couponError.set(null);
    this.couponControl.setValue('');
  }

  selectTrack(track: IndividualTrack): void {
    this.selectedTrack.set(track);
    this.submissionState.set('idle');
    this.serverError.set(null);
    this.couponApplied.set(false);
    this.couponError.set(null);
    this.form.reset();
    this.formOpenedAt = Date.now();
    setTimeout(() => {
      document.getElementById('enroll-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  }

  clearSelection(): void {
    this.selectedTrack.set(null);
    this.submissionState.set('idle');
    this.serverError.set(null);
    this.couponApplied.set(false);
    this.couponError.set(null);
  }

  hasError(control: FormControl<string>): boolean {
    return control.invalid && (control.dirty || control.touched);
  }

  onSubmit(): void {
    const track = this.selectedTrack();
    if (!track) {
      return;
    }

    this.serverError.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    if (!environment.individualTrainingApiUrl.startsWith('https://')) {
      this.submissionState.set('error');
      this.serverError.set('individual.error.notConfigured');
      return;
    }

    const { fullName, email, phone, paymentRef, website } = this.form.getRawValue();

    // Bot detected: pretend it worked so the bot learns nothing, but send nothing.
    if (isBotSubmission(website, this.formOpenedAt)) {
      this.submissionState.set('success');
      return;
    }

    const body = new URLSearchParams({
      fullName: fullName.trim(),
      email: email.trim(),
      phone: phone.trim(),
      paymentRef: paymentRef.trim(),
      course: track.name,
      priceEgp: String(this.effectivePrice(track)),
      priceUsd: String(this.effectivePriceUsd(track)),
      coupon: '',
      website,
      elapsedMs: String(Date.now() - this.formOpenedAt),
      source: 'individual-training-page',
      productType: track.productType ?? 'individual',
      submittedAt: new Date().toISOString(),
    });

    this.submissionState.set('submitting');

    this.http
      .post(environment.individualTrainingApiUrl, body.toString(), {
        headers: new HttpHeaders({ 'Content-Type': 'application/x-www-form-urlencoded' }),
        responseType: 'text',
      })
      .pipe(
        timeout(20000),
        finalize(() => {
          if (this.submissionState() === 'submitting') {
            this.submissionState.set('idle');
          }
        })
      )
      .subscribe({
        next: (responseText) => {
          try {
            const response = JSON.parse(responseText) as { success: boolean; message?: string };
            if (response.success) {
              this.submissionState.set('success');
            } else {
              this.submissionState.set('error');
              this.serverError.set(response.message ?? 'individual.error.server');
            }
          } catch {
            // Apps Script may return plain text on success; treat 2xx as success.
            this.submissionState.set('success');
          }
        },
        error: (err) => {
          this.submissionState.set('error');
          this.serverError.set(
            err?.name === 'TimeoutError' ? 'individual.error.timeout' : 'individual.error.network'
          );
        },
      });
  }
}
