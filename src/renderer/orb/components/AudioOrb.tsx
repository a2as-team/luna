import React from "react";
import { useState, useRef, useEffect } from "react";
import { gsap } from "gsap";
import { MotionPathPlugin } from "gsap/MotionPathPlugin";
import Lottie, { LottieRefCurrentProps } from "lottie-react";
import micAnimation from "../public/animations/mic.json";
import xAnimation from "../public/animations/x.json";
import ssAnimation from "../public/animations/ss.json";
import eyesAnimation from "../public/animations/eyes.json";

interface AudioOrbProps {
    color1: string;
    color2: string;
    color3: string;
    isSpeaking?: boolean;
    isMuted?: boolean;
    isSharingScreen?: boolean;
    audioData?: Float32Array | null;
    onDeactivate?: () => void;
    onMute?: () => void;
    onScreenShare?: () => void;
}

const AudioOrb: React.FC<AudioOrbProps> = ({
    color1,
    color2,
    color3,
    isSpeaking = false,
    isMuted = false,
    isSharingScreen = false,
    audioData = null,
    onDeactivate,
    onMute,
    onScreenShare,
}) => {
    const darkenColor = (rgbaString: string, amount: number = 20, opacity: number = 0.8): string => {
        // Extract RGBA values from string like "rgba(255, 0, 255, 0.5)"
        const match = rgbaString.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
        if (!match) return rgbaString;
        
        const r = Math.max(0, parseInt(match[1]) - amount);
        const g = Math.max(0, parseInt(match[2]) - amount);
        const b = Math.max(0, parseInt(match[3]) - amount);

        return `rgba(${r}, ${g}, ${b}, ${opacity})`;
    };
    const color2dark = darkenColor(color2, 20);
    const color3dark = darkenColor(color3, 20);
    const smallOrbShadow = darkenColor(color3, 20, 0.2);
    const borderGlow = 'rgba(255,255,255,0.5)';

    const [open, setOpen] = useState(false);
    const orbRef = useRef<HTMLDivElement | null>(null);
    const buttonsRef = useRef<HTMLButtonElement[]>([]);
    const animating = useRef(false); //this is the animation lock
    const orbAnimationRef = useRef<gsap.core.Timeline | null>(null);
    const lottieRefmic = useRef<LottieRefCurrentProps>(null);
    const lottieRefx = useRef<LottieRefCurrentProps>(null);
    const lottieRefss = useRef<LottieRefCurrentProps>(null);
    const lottieRefEyes = useRef<LottieRefCurrentProps>(null);
    const [muted, setMuted] = useState(false);

    const icons: Record<string, React.ReactNode> = {
        SS: (
            <Lottie
                lottieRef={lottieRefss}
                animationData={ssAnimation}
                loop={false}
                autoplay={false}
            />
        ),
        mute: (
            <Lottie
                lottieRef={lottieRefmic}
                animationData={micAnimation}
                loop={false}
                autoplay={false}
            />
        ),
        stop: (
            <Lottie
                lottieRef={lottieRefx}
                animationData={xAnimation}
                loop={false}
                autoplay={false}
            />
        ),
    };

    // HANDLERS

    const handleMouseEnter = () => {
        lottieRefEyes.current?.playSegments([30, 60], true);
        if (!open) {
            setOpen(true);
        }
    };

    const handleMouseLeave = () => {
        lottieRefEyes.current?.playSegments([75, 105], true);
        if (open) {
            setOpen(false);
        }
    };

    // BASIC ANIMATION FUNCTIONS.

    const animateButtonClick = (target: HTMLButtonElement) => {
        gsap.fromTo(
            target,
            {
                scale: 1,
                boxShadow: `
                    inset 0 0 15px ${borderGlow}, 
                    inset 20px 0 30px ${color2},
                    inset -10px 0 40px ${color3}
                `,
            },
            {
                boxShadow: `
                    inset 0 0 15px ${borderGlow}, 
                    inset 20px 0 30px ${color2dark},
                    inset -10px 0 40px ${color3dark},
                    0 0 0 ${borderGlow}
                `,
                scale: 0.9,
                duration: 0.15,
                yoyo: true,
                repeat: 1,
                ease: "power2.inOut",
                onComplete: () => {
                    if (target.matches(":hover")) {
                        animateButtonHoverEnter(target);
                    }
                },
            }
        );
        if (target === buttonsRef.current[2]) {
            //stop
            lottieRefx.current?.playSegments([0, 18], true);
        }
        if (target === buttonsRef.current[1]) {
            //mute
            if (!isMuted) {
                lottieRefmic.current?.playSegments([0, 18], true);
            } else {
                lottieRefmic.current?.playSegments([30, 60], true);
            }
        }
        if (target === buttonsRef.current[0]) {
            //mute
            if (isSharingScreen) {
                lottieRefss.current?.playSegments([0, 18], true);
            } else {
                lottieRefss.current?.playSegments([30, 60], true);
            }
        }
    };

    const animateButtonHoverEnter = (target: HTMLButtonElement) => {
        gsap.fromTo(
            target,
            {},
            {
            duration: 0.2,
            boxShadow: `
                inset 0 0 15px ${borderGlow}, 
                inset -10px 10px 30px ${color2},
                inset 20px -10px 40px ${color3},
                -7px 0px 7px ${smallOrbShadow}
            `,
            }
        );
        if (target === buttonsRef.current[2]) {
            lottieRefx.current?.playSegments([0, 18], true);
        }
    };

    const animateButtonHoverLeave = (target: HTMLButtonElement) => {
        gsap.fromTo(
            target,
            {},
            {
            duration: 0.2,
            boxShadow: `
                inset 0 0 15px ${borderGlow}, 
                inset 20px 0px 30px ${color2},
                inset -10px 0px 40px ${color3},
                0px 0px 0px ${smallOrbShadow}
            `,
            }
        );
    };

    const animateOrbClick = () => {
        if (!orbRef.current) return;

        gsap.fromTo(
            orbRef.current,
            {
            boxShadow: `
                inset 0 0 15px ${borderGlow}, 
                inset 20px 0 30px ${color2},
                inset -10px 0 40px ${color3},
                -10px 0 25px ${color2dark},
                10px 0 25px ${color3dark}
            `,
            },
            {
            boxShadow: `
                inset 0 0 25px ${borderGlow}, 
                inset 40px 0 60px ${color2},
                inset -20px 0 80px ${color3},
                -20px 0 50px ${color2dark},
                20px 0 50px ${color3dark}
            `,
                duration: 0.5,
                ease: "power2.inOut",
                yoyo: true,
                repeat: 1,
            }
        );
    };

    // REACT LISTENERS

    useEffect(() => {
        gsap.killTweensOf(buttonsRef.current);
        gsap.registerPlugin(MotionPathPlugin);
        if (open) {
            animating.current = true;
            gsap.to(buttonsRef.current, {
                opacity: 1,
                scale: 1,
                x: (i) => -100 + 50 * (Math.abs(i - 1) / 2),
                y: (i) => 60 - i * 60,
                stagger: 0.1,
                duration: 0.6,
                ease: "power3.inOut(1.7)",
                //motionPath: "M0,100 A100,100 0 0 1 -100,0",
                onComplete: () => {
                    animating.current = false; // allow closing
                },
            });
        } else {
            animating.current = true;
            gsap.to(buttonsRef.current, {
                opacity: 0,
                scale: 0,
                x: 0,
                y: 0,
                stagger: 0.05,
                duration: 0.5,
                ease: "power3.inOut(1.7)",
                onComplete: () => {
                    animating.current = false; // allow opening
                },
            });
        }

        // Cleanup function for button animations
        return () => {
            gsap.killTweensOf(buttonsRef.current);
        };
    }, [open]);

    useEffect(() => {
        if (!orbRef.current) return;

        if (orbAnimationRef.current) {
            orbAnimationRef.current.kill();
        }

        if (isSpeaking) {
            orbAnimationRef.current = gsap
                .timeline({ repeat: -1, yoyo: false })
                .fromTo(
                    orbRef.current,
                    {
                        scale: 1,
                        boxShadow: `
                            inset 0px 0px 15px ${borderGlow}, 

                            inset 20px 0px 30px ${color2},
                            inset -10px 0px 40px ${color3},

                            -10px 0px 25px ${color2dark},
                            10px 0px 25px ${color3dark}
                        `,
                    },
                    {
                        scale: 1.05,
                        boxShadow: `
                            inset 0px 0px 15px ${borderGlow}, 

                            inset 0px -20px 30px ${color2},
                            inset 0px 10px 40px ${color3},

                            5px -4px 25px ${color2dark},
                            -5px 4px 25px ${color3dark}
                        `,
                        duration: 0.2,
                    }
                )
                .to(
                    orbRef.current,
                    {
                        scale: 1.1,
                        boxShadow: `
                            inset 0px 0px 15px ${borderGlow}, 

                            inset -20px 0px 30px ${color2},
                            inset 10px 0px 40px ${color3},

                            5px -4px 25px ${color2dark},
                            -5px 4px 25px ${color3dark}
                        `,
                        duration: 0.2,
                    }
                )
                .to(
                    orbRef.current,
                    {
                        scale: 1.05,
                        boxShadow: `
                            inset 0px 0px 15px ${borderGlow}, 

                            inset 0px 20px 30px ${color2},
                            inset 0px -10px 40px ${color3},
                            
                            5px -4px 25px ${color2dark},
                            -5px 4px 25px ${color3dark}
                        `,
                        duration: 0.2,
                    }
                )
                .to(
                    orbRef.current,
                    {
                        scale: 1,
                        boxShadow: `
                            inset 0px 0px 15px ${borderGlow}, 

                            inset 20px 0px 30px ${color2},
                            inset -10px 0px 40px ${color3},

                            -10px 0px 25px ${color2dark},
                            10px 0px 25px ${color3dark}
                        `,
                    duration: 0.2,
                });
        } else {
            orbAnimationRef.current = gsap
                .timeline({ repeat: -1, yoyo: true })
                .fromTo(
                    orbRef.current,
                    {
                        scale: 1,
                        boxShadow: `
                            inset 0px 0px 15px ${borderGlow}, 

                            inset 20px 0px 30px ${color2},
                            inset -10px 0px 40px ${color3},

                            -10px 0px 25px ${color2dark},
                            10px 0px 25px ${color3dark}
                        `,
                    },
                    {
                        scale: 1.1,
                        duration: 1.5,
                        ease: "power2.inOut",
                        boxShadow: `
                            inset 0px 0px 15px ${borderGlow}, 

                            inset -20px 0px 30px ${color2},
                            inset 10px 0px 40px ${color3},

                            5px -4px 25px ${color2dark},
                            -5px 4px 25px ${color3dark}
                        `,
                    }
                );
        }

        return () => {
            if (orbAnimationRef.current) {
                orbAnimationRef.current.kill();
            }
        };
    }, [isSpeaking, color1, color2, color3, color2dark, color3dark, borderGlow]);

    useEffect(() => {
        const interval = setInterval(() => {
            if (!open) {
                lottieRefEyes.current?.playSegments([0, 30], true);
            }
        }, 3000);

        return () => {
            clearInterval(interval);
        };
    }, [open]);

    return (
        <div
            className="flex items-center justify-center w-full h-full bg-transparent"
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}>
        
        <div
            ref={orbRef}
            className="relative w-28 h-28 rounded-full cursor-pointer flex items-center justify-center shadow-xl"
            style={{
            background: `radial-gradient(circle, ${color1}, ${borderGlow})`,
            boxShadow: isSpeaking? 
                //SPEAKING PART
                `
                inset 0px 0px 15px ${borderGlow}, 
                inset 20px 0px 30px ${color2},
                inset -10px 0px 40px ${color3},
                -10px 0px 25px ${color2dark},
                10px 0px 25px ${color3dark}

                `
                        : // NOT SPEAKING PART syntax: coord x / coord y / radius

                `inset 0px 0px 15px ${borderGlow}, 
                inset 20px 0px 30px ${color2},
                inset -10px 0px 40px ${color3},
                -10px 0px 25px ${color2dark},
                10px 0px 25px ${color3dark}
                `, 

            }}
        >
            
        {/* Orb Center */}
        <span className="text-${borderGlow} font-bold select-none"></span>

        {/* Hidden Buttons */}
        {["SS", "mute", "stop"].map((label, i) => (
            <button
                key={i}
                ref={(el) => {
                if (el) buttonsRef.current[i] = el;
                }}
                onClick={(e) => {
                    animateButtonClick(e.currentTarget); //THIS IS THE ANIMATION 
                    if (label === "stop" && onDeactivate) 
                        onDeactivate();
                    if (label === "mute" && onMute) 
                        onMute();
                    if (label === "SS" && onScreenShare) 
                        onScreenShare();
                }}

                onMouseEnter={(e) => {
                    if (animating.current) return;
                    animateButtonHoverEnter(e.currentTarget);
                }}

                onMouseLeave={(e) => {
                    if (animating.current) return;
                    animateButtonHoverLeave(e.currentTarget);
                }}

                className="absolute w-12 h-12 rounded-full text-${borderGlow} opacity-0 shadow-md hover:scale-110"
                style={{
                    background: "rgba(255, 255, 255, 0.1)",
                    boxShadow: 
                        `inset 0 0 15px ${borderGlow}, 
                        inset 20px 0 30px ${color2},
                        inset -10px 0 40px ${color3}
                        `,
                        }}
                    >
                        {icons[label]}
                    </button>
                ))}
                <div>
                    <Lottie
                        lottieRef={lottieRefEyes}
                        animationData={eyesAnimation}
                        loop={false}
                        autoplay={false}
                    />
                </div>
            </div>
        </div>
    );
};

export default AudioOrb;
