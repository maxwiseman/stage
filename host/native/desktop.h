#pragma once
#import <AppKit/AppKit.h>

// Only instantiated for an interactive launch of the installed app.
@interface StageDesktop : NSObject <NSApplicationDelegate, NSMenuDelegate, NSMenuItemValidation>
@property(nonatomic, readonly) BOOL stopping;
- (void)addFileMenu:(NSMenu *)bar;
- (void)showDeck:(NSWindow *)window presenter:(NSWindow *)notes;
- (void)leftFullScreen;
- (void)waitForBuild:(NSTask *)task;
@end

extern StageDesktop *desktop;
void stage_end_session(void);
void stage_disconnect(void);
NSString *stage_app_socket(void);
